import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, KeyRound, LogOut, Menu, Moon, Paperclip, Plus, Search, Send, Shield, Sun, Trash2, User as UserIcon, X } from 'lucide-react';
import * as XLSX from 'xlsx-republish';
import { authApi, chatApi } from './api';
import type { ClaraAttachmentPayload, ClientUser, StoredConversation, StoredMessage, WorkflowType } from './types';
import type { ClientSessionConfig } from './types/workflow';
import { initializeScreenMode } from './utils/screenManager';
import { findMessageContainer, getMessageIdFromContainer, persistMessageTablesToServer } from './utils/tablePersistence';
import { hydrateClientSqliteFromServer } from './utils/eAuditSqliteStore';
import type { LeadBalanceSavedData } from './utils/leadBalanceEngine';
import type { EchantillonnageSavedData } from './utils/echantillonnageEngine';
import { registerMissionTemplatesBridge, type EAuditMissionTemplatesAPI } from './utils/missionTemplatesBridge';
import { claraAttachmentService } from './utils/claraAttachmentService';
import LoginView from './components/LoginView';
import DemarrerMenu from './components/DemarrerMenu';
import ScreenSelector from './components/ScreenSelector';
import MessageRenderer from './components/MessageRenderer';
import ApiKeysModal from './components/ApiKeysModal';
import AdminPortal from './components/AdminPortal';
import TemplateChatContextMenu from './components/TemplateChatContextMenu';

declare global {
  interface Window {
    XLSX?: typeof XLSX;
    eauditMissionTemplatesAPI?: EAuditMissionTemplatesAPI;
    claraverseSyncAPI?: {
      getCurrentSessionId: () => string;
      getSavedConsolidation: (table: HTMLTableElement) => { fullContent?: string; simpleContent?: string } | null;
      saveConsolidation: (table: HTMLTableElement, payload: { fullContent?: string; simpleContent?: string }) => void;
      forceSaveTable: (table: Element) => void;
      notifyTableUpdate?: (tableId: string, table: Element, source?: string) => void;
      saveAllTables: () => void;
    };
  }
}

function deduplicateById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) {
    if (!item || !item.id) continue;
    seen.set(item.id, item);
  }
  return Array.from(seen.values());
}

function mergeUniqueMessages(existing: StoredMessage[], incoming: StoredMessage[]): StoredMessage[] {
  const byId = new Map<string, StoredMessage>();
  for (const msg of existing) {
    if (msg && msg.id) byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    if (msg && msg.id) byId.set(msg.id, msg);
  }
  return Array.from(byId.values());
}

const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<ClientUser | null>(null);
  const [view, setView] = useState<'chat' | 'admin'>('chat');

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eaudit_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [workflowType, setWorkflowType] = useState<WorkflowType>('n8n');
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<ClaraAttachmentPayload[]>([]);
  const [extractingAttachments, setExtractingAttachments] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [apiKeysOpen, setApiKeysOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('eaudit_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Initialize widescreen manager once
  useEffect(() => {
    initializeScreenMode();
  }, []);

  // Load current user on startup
  useEffect(() => {
    void authApi
      .me()
      .then((res) => {
        if (res.success && res.user) {
          setUser(res.user);
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true));
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const res = await chatApi.listConversations();
      const list = deduplicateById(res.conversations || []);
      setConversations(list);
      if (!activeConvIdRef.current && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    } catch (err) {
      console.error('[E-audit] Failed to load conversations:', err);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadConversations();
    } else {
      setConversations([]);
      setActiveConvId(null);
      setMessages([]);
    }
  }, [user, loadConversations]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!user || !activeConvId) {
      setMessages([]);
      return;
    }
    if (skipNextConvLoadRef.current === activeConvId) {
      skipNextConvLoadRef.current = null;
      window.setTimeout(() => {
        window.dispatchEvent(new Event('claraverse:sync:ready'));
      }, 120);
      return;
    }
    let cancelled = false;
    chatApi
      .getConversation(activeConvId)
      .then((res) => {
        if (!cancelled) {
          setMessages(deduplicateById(res.messages || []));
          setWorkflowType(res.conversation.type);
          window.setTimeout(() => {
            window.dispatchEvent(new Event('claraverse:sync:ready'));
          }, 120);
        }
      })
      .catch((err) => console.error('[E-audit] Failed to load conversation:', err));

    return () => {
      cancelled = true;
    };
  }, [user, activeConvId]);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  // Cleanup polling timer on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  // Keep fresh refs for async table persistence and templates bridge callbacks
  const activeConvIdRef = useRef<string | null>(activeConvId);
  const skipNextConvLoadRef = useRef<string | null>(null);
  const messagesRef = useRef<StoredMessage[]>(messages);
  const conversationsRef = useRef<StoredConversation[]>(conversations);
  const userRef = useRef<ClientUser | null>(user);
  const pendingSaveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingSaveTargetsRef = useRef<Map<string, Element>>(new Map());

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
    void hydrateClientSqliteFromServer({
      client: fullName,
      email: user.email,
      userSignature: user.username,
    });
  }, [user]);

  const applyLocalSyncedMessageContent = useCallback((messageId: string, newContent: string) => {
    const syncedAt = Date.now();
    messagesRef.current = messagesRef.current.map((m) => (m.id === messageId ? { ...m, content: newContent, metadata: { ...m.metadata, _domSyncedAt: syncedAt } } : m));
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: newContent, metadata: { ...m.metadata, _domSyncedAt: syncedAt } } : m)));
  }, []);

  const applyLocalSyncedLeadBalanceData = useCallback((messageId: string, leadBalanceData: LeadBalanceSavedData) => {
    const syncedAt = Date.now();
    const updateMsg = (m: StoredMessage): StoredMessage => (m.id === messageId ? { ...m, metadata: { ...m.metadata, leadBalanceData, _leadDomSyncedAt: syncedAt } } : m);
    messagesRef.current = messagesRef.current.map(updateMsg);
    setMessages((prev) => prev.map(updateMsg));
  }, []);

  const applyLocalSyncedSamplingData = useCallback((messageId: string, samplingData: EchantillonnageSavedData) => {
    const syncedAt = Date.now();
    const updateMsg = (m: StoredMessage): StoredMessage => (m.id === messageId ? { ...m, metadata: { ...m.metadata, samplingData, _samplingDomSyncedAt: syncedAt } } : m);
    messagesRef.current = messagesRef.current.map(updateMsg);
    setMessages((prev) => prev.map(updateMsg));
  }, []);

  const patchMessageMetadata = useCallback((messageId: string, metadataPatch: Record<string, unknown>) => {
    const applyPatch = (m: StoredMessage): StoredMessage => {
      if (m.id !== messageId) return m;
      const nextMeta: Record<string, unknown> = { ...(m.metadata || {}), ...metadataPatch };
      delete nextMeta._leadDomSyncedAt;
      delete nextMeta._samplingDomSyncedAt;
      return {
        ...m,
        metadata: nextMeta as StoredMessage['metadata'],
      };
    };
    messagesRef.current = messagesRef.current.map(applyPatch);
    setMessages((prev) => prev.map(applyPatch));
  }, []);

  const saveLeadBalanceData = useCallback(
    (messageId: string, leadBalanceData: LeadBalanceSavedData, options?: { syncOnly?: boolean }) => {
      if (options?.syncOnly) {
        applyLocalSyncedLeadBalanceData(messageId, leadBalanceData);
      } else {
        patchMessageMetadata(messageId, { leadBalanceData });
      }
      const convId = activeConvIdRef.current;
      if (!convId) return;
      void chatApi
        .patchMessage(convId, messageId, {
          metadataPatch: { leadBalanceData },
        })
        .catch((err) => console.warn('[LeadBalancePersistence] Save error:', err));
    },
    [applyLocalSyncedLeadBalanceData, patchMessageMetadata]
  );

  const saveSamplingData = useCallback(
    (messageId: string, samplingData: EchantillonnageSavedData, options?: { syncOnly?: boolean }) => {
      if (options?.syncOnly) {
        applyLocalSyncedSamplingData(messageId, samplingData);
      } else {
        patchMessageMetadata(messageId, { samplingData });
      }
      const convId = activeConvIdRef.current;
      if (!convId) return;
      void chatApi
        .patchMessage(convId, messageId, {
          metadataPatch: { samplingData },
        })
        .catch((err) => console.warn('[SamplingPersistence] Save error:', err));
    },
    [applyLocalSyncedSamplingData, patchMessageMetadata]
  );

  const replaceTemplateMessageContent = useCallback((messageId: string, newContent: string, metadataPatch?: Record<string, unknown>) => {
    const applyPatch = (m: StoredMessage): StoredMessage => {
      if (m.id !== messageId) return m;
      const nextMeta: Record<string, unknown> = { ...(m.metadata || {}), ...(metadataPatch || {}) };
      delete nextMeta._domSyncedAt;
      return {
        ...m,
        content: newContent,
        metadata: nextMeta as StoredMessage['metadata'],
      };
    };
    messagesRef.current = messagesRef.current.map(applyPatch);
    setMessages((prev) => prev.map(applyPatch));
  }, []);

  const appendTemplateMessage = useCallback((message: StoredMessage) => {
    if (activeConvIdRef.current && message.conversationId !== activeConvIdRef.current) return;
    if (messagesRef.current.some((m) => m.id === message.id)) return;
    const nextList = [...messagesRef.current, message];
    messagesRef.current = nextList;
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
  }, []);

  const removeTemplateMessage = useCallback((messageId: string) => {
    const nextList = messagesRef.current.filter((m) => m.id !== messageId);
    messagesRef.current = nextList;
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const handleUpdateMessageContent = useCallback((messageId: string, nextContent: string) => {
    messagesRef.current = messagesRef.current.map((m) => (m.id === messageId ? { ...m, content: nextContent } : m));
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: nextContent } : m)));
    const convId = activeConvIdRef.current;
    if (!convId) return;
    void chatApi.patchMessage(convId, messageId, { content: nextContent }).catch((err) => {
      console.warn('[DocTemplatePersistence] Save error:', err);
    });
  }, []);

  const handleSendStepContentToChat = useCallback((content: string) => {
    setInputValue(content);
    void navigator.clipboard?.writeText(content).catch(() => undefined);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  }, []);

  const persistTargetElement = useCallback(
    (targetEl: Element, keepalive = false) => {
      void persistMessageTablesToServer(targetEl, {
        conversationId: activeConvIdRef.current,
        messages: messagesRef.current,
        onLocalUpdated: applyLocalSyncedMessageContent,
        onLeadBalanceUpdated: applyLocalSyncedLeadBalanceData,
        onSamplingUpdated: applyLocalSyncedSamplingData,
        keepalive,
      })
        .then((saved) => {
          if (saved) {
            document.dispatchEvent(new CustomEvent('claraverse:save:complete', { detail: { timestamp: Date.now() } }));
          }
        })
        .catch((err) => console.warn('[TablePersistence] Save error:', err));
    },
    [applyLocalSyncedLeadBalanceData, applyLocalSyncedMessageContent, applyLocalSyncedSamplingData]
  );

  const markLeadBalanceTableEdited = (targetEl: Element) => {
    const tbl = targetEl instanceof HTMLTableElement ? targetEl : targetEl.closest?.('table');
    if (tbl && tbl.closest('[data-lead-section-id]')) {
      tbl.setAttribute('data-lead-table-edited', 'true');
    }
  };

  const markEchantillonnageTableEdited = (targetEl: Element) => {
    const tbl = targetEl instanceof HTMLTableElement ? targetEl : targetEl.closest?.('table');
    if (tbl && tbl.closest('[data-echantillonnage-section-id]')) {
      tbl.setAttribute('data-echantillonnage-table-edited', 'true');
    }
  };

  const scheduleTargetPersist = useCallback(
    (targetEl: Element) => {
      markLeadBalanceTableEdited(targetEl);
      markEchantillonnageTableEdited(targetEl);
      const container = findMessageContainer(targetEl);
      const messageId = getMessageIdFromContainer(container);
      if (!container || !messageId) return;

      pendingSaveTargetsRef.current.set(messageId, container);
      const existingTimer = pendingSaveTimersRef.current.get(messageId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(() => {
        pendingSaveTimersRef.current.delete(messageId);
        pendingSaveTargetsRef.current.delete(messageId);
        persistTargetElement(container, false);
      }, 120);
      pendingSaveTimersRef.current.set(messageId, timer);
    },
    [persistTargetElement]
  );

  const handleSaveTableChangesByMessageId = useCallback(
    (messageId: string) => {
      const container = document.querySelector(`[data-eaudit-message-id="${messageId}"], [data-message-id="${messageId}"]`);
      if (container) {
        scheduleTargetPersist(container);
      }
    },
    [scheduleTargetPersist]
  );

  // Expose XLSX globally & flush pending table saves on page unload
  useEffect(() => {
    window.XLSX = XLSX;
    const timers = pendingSaveTimersRef.current;
    const targets = pendingSaveTargetsRef.current;

    const flushPendingSaves = () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      targets.forEach((el) => {
        persistTargetElement(el, true);
      });
      targets.clear();
    };

    window.addEventListener('beforeunload', flushPendingSaves);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSaves);
      flushPendingSaves();
    };
  }, [persistTargetElement]);

  // Bridge for /public/scripts/menu.js and /public/scripts/conso.js
  useEffect(() => {
    const resolveMessageAndTableId = (table: HTMLTableElement): { messageId: string; tableKey: string } | null => {
      const msgEl = findMessageContainer(table);
      const messageId = getMessageIdFromContainer(msgEl);
      if (!messageId) return null;
      const tableKey = table.dataset.sourceTableId || table.dataset.tableId || table.dataset.forTable || 'default_table';
      return { messageId, tableKey };
    };

    window.claraverseSyncAPI = {
      getCurrentSessionId: () => activeConvIdRef.current || 'default_session',
      getSavedConsolidation: (table: HTMLTableElement) => {
        const info = resolveMessageAndTableId(table);
        if (!info) return null;
        const msg = messagesRef.current.find((m) => m.id === info.messageId);
        const consoMap = msg?.metadata?.consoData;
        if (!consoMap) return null;
        return consoMap[info.tableKey] || Object.values(consoMap)[0] || null;
      },
      saveConsolidation: (table: HTMLTableElement, payload: { fullContent?: string; simpleContent?: string }) => {
        const convId = activeConvIdRef.current;
        if (!convId) return;
        const info = resolveMessageAndTableId(table);
        if (!info) return;
        void chatApi
          .patchMessage(convId, info.messageId, {
            metadataPatch: {
              consoData: {
                [info.tableKey]: {
                  fullContent: payload.fullContent,
                  simpleContent: payload.simpleContent,
                  updatedAt: Date.now(),
                },
              },
            },
          })
          .catch((err) => console.warn('[claraverseSyncAPI] saveConsolidation error:', err));
      },
      forceSaveTable: (target: Element) => {
        if (!target) return;
        scheduleTargetPersist(target);
      },
      notifyTableUpdate: (_tableId: string, table: Element) => {
        if (!table) return;
        scheduleTargetPersist(table);
      },
      saveAllTables: () => {
        document.querySelectorAll('[data-eaudit-message-id], [data-message-id]').forEach((container) => {
          persistTargetElement(container, false);
        });
      },
    };

    const unregisterTemplatesBridge = registerMissionTemplatesBridge({
      getUser: () => userRef.current,
      getActiveConvId: () => activeConvIdRef.current,
      getConversations: () => conversationsRef.current,
      getMessages: () => messagesRef.current,
      replaceMessageContent: replaceTemplateMessageContent,
      appendMessage: appendTemplateMessage,
      removeMessage: removeTemplateMessage,
      patchMessageMetadata,
    });

    return () => {
      unregisterTemplatesBridge();
    };
  }, [appendTemplateMessage, patchMessageMetadata, persistTargetElement, removeTemplateMessage, replaceTemplateMessageContent, scheduleTargetPersist]);

  const handleNewMission = async () => {
    if (!user) return;
    try {
      const res = await chatApi.createConversation({
        name: 'Nouvelle mission E-audit',
        type: workflowType,
      });
      setConversations((prev) => deduplicateById([res.conversation, ...prev]));
      setActiveConvId(res.conversation.id);
      setMessages([]);
      setView('chat');
    } catch (err) {
      console.error('[E-audit] Create conversation failed:', err);
    }
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await chatApi.deleteConversation(id);
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeConvId === id) {
          setActiveConvId(next[0]?.id || null);
        }
        return next;
      });
    } catch (err) {
      console.error('[E-audit] Delete conversation failed:', err);
    }
  };

  const handleInsertCommand = (command: string) => {
    setInputValue(command);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setAttachmentError(null);
    setExtractingAttachments(true);
    try {
      const { attachments: extracted, errors } = await claraAttachmentService.processFileAttachments(files);
      if (extracted.length > 0) {
        setAttachments((prev) => [...prev, ...extracted]);
      }
      if (errors.length > 0) {
        setAttachmentError(errors.join(' | '));
      }
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Erreur lors du traitement des pièces jointes.');
    } finally {
      setExtractingAttachments(false);
    }
  };

  const pollJobUntilDone = (convId: string, jobId: string) => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
    }
    let consecutiveErrors = 0;
    pollTimerRef.current = window.setInterval(async () => {
      try {
        const statusRes = await chatApi.getJobStatus(convId, jobId);
        consecutiveErrors = 0;
        if (statusRes.status === 'completed' && statusRes.assistantMessage) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          if (activeConvIdRef.current === convId) {
            setMessages((prev) => mergeUniqueMessages(prev, [statusRes.assistantMessage!]));
          }
          setConversations((prev) => prev.map((c) => (c.id === statusRes.conversation.id ? statusRes.conversation : c)));
          setSending(false);
        }
      } catch (err) {
        consecutiveErrors += 1;
        console.warn(`[E-audit] Poll retry (${consecutiveErrors}/5):`, err);
        if (consecutiveErrors >= 5) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setSending(false);
        }
      }
    }, 2000);
  };

  const handleSendMessage = async () => {
    const trimmed = inputValue.trim();
    if (!trimmed || sending || !user) return;

    setSending(true);
    try {
      let convId: string;
      if (activeConvId) {
        convId = activeConvId;
      } else {
        const created = await chatApi.createConversation({
          name: 'Nouvelle mission E-audit',
          type: workflowType,
        });
        convId = created.conversation.id;
        skipNextConvLoadRef.current = convId;
        setConversations((prev) => deduplicateById([created.conversation, ...prev]));
        setMessages([]);
        setActiveConvId(convId);
      }

      const outgoingAttachments = attachments.length > 0 ? attachments : undefined;
      setInputValue('');
      setAttachments([]);

      const res = await chatApi.sendMessage(convId, {
        content: trimmed,
        attachments: outgoingAttachments,
      });

      const incoming: StoredMessage[] = [res.userMessage];
      if (res.assistantMessage) incoming.push(res.assistantMessage);

      if (activeConvIdRef.current === convId || !activeConvIdRef.current) {
        setMessages((prev) => mergeUniqueMessages(prev, incoming));
      }
      setConversations((prev) => prev.map((c) => (c.id === res.conversation.id ? res.conversation : c)));

      if (res.pending && res.jobId) {
        pollJobUntilDone(convId, res.jobId);
      } else {
        setSending(false);
      }
    } catch (err) {
      console.error('[E-audit] Send error:', err);
      setSending(false);
    }
  };

  const handleCopyMessage = async (msg: StoredMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await authApi.logout();
    setUser(null);
    setView('chat');
  };

  const uniqueMessages = useMemo(() => deduplicateById(messages), [messages]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deduplicateById(conversations).filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const activeConversation = useMemo(() => conversations.find((c) => c.id === activeConvId) || null, [conversations, activeConvId]);

  const activeSoftwareCount = useMemo(() => {
    if (!user) return 0;
    return Object.values(user.softwareAccess || {}).filter((s) => s.isActive).length;
  }, [user]);

  const totalSoftwares = useMemo(() => {
    if (!user) return 11;
    return Object.keys(user.softwareAccess || {}).length || 11;
  }, [user]);

  const userSession = useMemo<ClientSessionConfig | undefined>(() => {
    if (!user) return undefined;
    const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
    return {
      client: fullName,
      email: user.email || undefined,
      userSignature: user.username,
    };
  }, [user]);

  if (!authChecked) {
    return <div className='h-screen flex items-center justify-center bg-white dark:bg-gray-950 text-gray-600 dark:text-gray-300 text-sm'>Chargement d&apos;E-audit...</div>;
  }

  if (!user) {
    return (
      <LoginView
        onAuthenticated={(loggedUser, goToAdmin) => {
          setUser(loggedUser);
          if (goToAdmin) setView('admin');
        }}
      />
    );
  }

  return (
    <div className='h-screen flex bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 overflow-hidden'>
      {/* Sidebar */}
      {sidebarOpen && (
        <aside className='w-72 shrink-0 bg-stone-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col h-full'>
          {/* Brand Header */}
          <div className='h-14 px-4 flex items-center justify-between border-b border-gray-200 dark:border-gray-800 shrink-0'>
            <div className='flex items-center gap-2.5'>
              <img src='/logo.png' alt='E-audit' className='w-8 h-8 rounded-lg object-contain' />
              <div>
                <div className='font-bold text-sm text-gray-900 dark:text-white leading-tight'>E-audit</div>
                <div className='text-[10px] font-semibold tracking-wider text-gray-500 uppercase'>Audit &amp; Contrôle</div>
              </div>
            </div>
            <button type='button' onClick={() => setSidebarOpen(false)} className='p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 dark:hover:bg-gray-800 cursor-pointer' title='Réduire la barre latérale'>
              <Menu className='w-4 h-4' />
            </button>
          </div>

          {/* New Mission & Mode */}
          <div className='p-3 space-y-2.5 border-b border-gray-200 dark:border-gray-800 shrink-0'>
            <button type='button' onClick={handleNewMission} className='w-full py-2.5 px-3 rounded-xl bg-[#6b1102] hover:bg-[#8b2112] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer'>
              <Plus className='w-4 h-4' />
              <span>Nouvelle mission</span>
            </button>

            <div className='grid grid-cols-2 bg-gray-200/70 dark:bg-gray-800 p-0.5 rounded-lg text-xs font-medium'>
              <button type='button' onClick={() => setWorkflowType('n8n')} className={`py-1.5 rounded-md cursor-pointer transition-colors ${workflowType === 'n8n' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-xs' : 'text-gray-600 dark:text-gray-400'}`}>
                Standard n8n
              </button>
              <button type='button' onClick={() => setWorkflowType('n8n-multi-workflow')} className={`py-1.5 rounded-md cursor-pointer transition-colors ${workflowType === 'n8n-multi-workflow' ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-xs' : 'text-gray-600 dark:text-gray-400'}`}>
                Multi-Workflow
              </button>
            </div>

            <div className='relative'>
              <Search className='w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2' />
              <input type='text' value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder='Rechercher...' className='w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs focus:outline-none focus:ring-1 focus:ring-[#6b1102]' />
            </div>
          </div>

          {/* History List */}
          <div className='flex-1 overflow-y-auto px-2 py-2 space-y-1'>
            <div className='px-2 py-1 text-[11px] font-bold tracking-wider text-gray-400 uppercase'>Historique ({filteredConversations.length})</div>
            {filteredConversations.length === 0 ? (
              <div className='px-3 py-6 text-center text-xs text-gray-400'>Aucune mission enregistrée</div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConvId && view === 'chat';
                const dateStr = new Date(conv.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setView('chat');
                    }}
                    className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${isActive ? 'bg-[#6b1102]/10 text-[#6b1102] dark:bg-[#6b1102]/25 dark:text-[#ffb4a9]' : 'hover:bg-gray-200/60 dark:hover:bg-gray-800/60 text-gray-700 dark:text-gray-300'}`}
                  >
                    <div className='min-w-0 flex-1'>
                      <div className='text-xs font-medium truncate'>{conv.name}</div>
                      <div className='text-[10px] text-gray-400 mt-0.5'>
                        {conv.type === 'n8n-multi-workflow' ? 'multi' : 'n8n'} · {dateStr}
                      </div>
                    </div>
                    <button type='button' onClick={(e) => handleDeleteConversation(conv.id, e)} className='opacity-0 group-hover:opacity-100 p-1 rounded text-gray-400 hover:text-red-600 transition-opacity cursor-pointer' title='Supprimer la mission'>
                      <Trash2 className='w-3.5 h-3.5' />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* User Footer */}
          <div className='p-3 border-t border-gray-200 dark:border-gray-800 space-y-2 shrink-0 bg-white/60 dark:bg-gray-900/80'>
            <div className='flex items-center justify-between gap-2 px-1'>
              <div className='flex items-center gap-2.5 min-w-0'>
                <div className='w-8 h-8 rounded-full bg-[#6b1102]/10 text-[#6b1102] dark:text-[#ff6b5b] flex items-center justify-center shrink-0'>
                  <UserIcon className='w-4 h-4' />
                </div>
                <div className='min-w-0'>
                  <div className='text-xs font-bold text-gray-900 dark:text-white truncate'>{user.username}</div>
                  <div className='text-[11px] text-gray-500 dark:text-gray-400'>{user.role === 'admin' ? 'Administrateur' : `${activeSoftwareCount}/${totalSoftwares} logiciel(s)`}</div>
                </div>
              </div>
              <button type='button' onClick={() => setIsDark((d) => !d)} className='p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 dark:hover:bg-gray-800 cursor-pointer' title={isDark ? 'Mode clair' : 'Mode sombre'}>
                {isDark ? <Sun className='w-4 h-4' /> : <Moon className='w-4 h-4' />}
              </button>
            </div>

            <button type='button' onClick={() => setView((v) => (v === 'admin' ? 'chat' : 'admin'))} className='w-full py-2 px-3 rounded-xl bg-amber-900/10 hover:bg-amber-900/20 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-[#6b1102] dark:text-[#ffb4a9] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors'>
              <Shield className='w-3.5 h-3.5' />
              <span>{view === 'admin' ? 'Retour au Chat' : 'Admin'}</span>
            </button>

            <button type='button' onClick={handleLogout} className='w-full py-2 px-3 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors'>
              <LogOut className='w-3.5 h-3.5' />
              <span>Se déconnecter</span>
            </button>
          </div>
        </aside>
      )}

      {/* Main Content */}
      {view === 'admin' ? (
        <AdminPortal onBackToChat={() => setView('chat')} />
      ) : (
        <main className='flex-1 flex flex-col min-w-0 h-full overflow-hidden'>
          {/* Topbar */}
          <header className='h-14 px-4 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex items-center justify-between gap-3 shrink-0'>
            <div className='flex items-center gap-3 min-w-0'>
              {!sidebarOpen && (
                <button type='button' onClick={() => setSidebarOpen(true)} className='p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer' title='Ouvrir la barre latérale'>
                  <Menu className='w-4 h-4' />
                </button>
              )}
              <img src='/logo.png' alt='E-audit' className='w-7 h-7 rounded object-contain shrink-0' />
              <div className='min-w-0'>
                <div className='flex items-center gap-2'>
                  <span className='font-bold text-sm text-gray-900 dark:text-white truncate'>{activeConversation ? activeConversation.name : 'E-audit'}</span>
                  {activeConversation && <span className='px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#6b1102]/10 text-[#6b1102] dark:bg-[#6b1102]/30 dark:text-[#ffb4a9]'>{activeConversation.type}</span>}
                </div>
              </div>
            </div>

            <div className='flex items-center gap-2 shrink-0'>
              <span className='hidden lg:inline text-xs text-gray-400 mr-2'>Automatisez vos activités, d&apos;audit, risque et contrôle</span>
              <ScreenSelector />
              <button type='button' onClick={() => setView('admin')} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer'>
                <Shield className='w-3.5 h-3.5 text-[#6b1102] dark:text-[#ff6b5b]' />
                <span>Admin</span>
              </button>
            </div>
          </header>

          {/* Messages Scroll Area */}
          <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-6 bg-white dark:bg-gray-950'>
            <div data-widescreen-target='container' className='max-w-4xl mx-auto space-y-6'>
              {uniqueMessages.length === 0 ? (
                <div className='py-16 text-center space-y-4'>
                  <img src='/logo.png' alt='E-audit' className='w-16 h-16 mx-auto rounded-2xl shadow-sm object-contain' />
                  <h2 className='text-xl font-bold text-gray-900 dark:text-white'>Bienvenue sur E-audit</h2>
                  <p className='text-sm text-gray-500 dark:text-gray-400 max-w-lg mx-auto'>
                    Utilisez le menu <strong>Démarrer</strong> ci-dessous pour générer un programme de travail, une feuille de couverture, une cartographie des risques, ou réviser le CIA.
                  </p>
                </div>
              ) : (
                uniqueMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const timeStr = new Date(msg.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                  if (isUser) {
                    return (
                      <div key={msg.id} className='flex justify-end'>
                        <div className='max-w-xl bg-[#6b1102] text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm text-sm whitespace-pre-wrap'>{msg.content}</div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className='flex gap-3 sm:gap-4 items-start'>
                      <img src='/logo.png' alt='E-audit' className='w-8 h-8 rounded-lg object-contain shrink-0 mt-1 border border-gray-200 dark:border-gray-800' />
                      <div data-widescreen-target='bubble' className='flex-1 min-w-0'>
                        <div data-widescreen-target='bubble-inner' className='bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl rounded-tl-sm p-4 sm:p-5 shadow-xs'>
                          <MessageRenderer message={msg} isDark={isDark} userSession={userSession} onSaveTableChanges={handleSaveTableChangesByMessageId} onUpdateMessageContent={handleUpdateMessageContent} onSendMessageToChat={handleSendStepContentToChat} onSaveLeadBalanceData={saveLeadBalanceData} onSaveSamplingData={saveSamplingData} />

                          <div className='mt-3 pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-[11px] text-gray-400'>
                            <span>
                              {timeStr}
                              {msg.metadata?.caseName ? ` · ${msg.metadata.caseName}` : ''}
                            </span>
                            <button type='button' onClick={() => handleCopyMessage(msg)} className='inline-flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer'>
                              {copiedMsgId === msg.id ? <Check className='w-3 h-3 text-emerald-500' /> : <Copy className='w-3 h-3' />}
                              <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className='flex gap-3 items-start'>
                  <img src='/logo.png' alt='E-audit' className='w-8 h-8 rounded-lg object-contain shrink-0 animate-pulse' />
                  <div className='bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl px-4 py-3 text-xs text-gray-500 dark:text-gray-400'>Traitement du workflow E-audit en cours...</div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Composer Area */}
          <div className='border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-4 py-3 shrink-0'>
            <div className='max-w-4xl mx-auto'>
              {attachmentError && (
                <div className='mb-2 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2'>
                  <span>{attachmentError}</span>
                  <button type='button' onClick={() => setAttachmentError(null)} className='hover:opacity-70 cursor-pointer'>
                    <X className='w-3.5 h-3.5' />
                  </button>
                </div>
              )}

              {(attachments.length > 0 || extractingAttachments) && (
                <div className='flex flex-wrap items-center gap-1.5 mb-2'>
                  {attachments.map((att, idx) => (
                    <span key={att.id || idx} className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#6b1102]/10 text-[#6b1102] dark:text-[#ffb4a9] text-xs font-medium'>
                      <span>{att.name}</span>
                      <span className='text-[10px] opacity-75 uppercase'>({att.type})</span>
                      <button type='button' onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))} className='hover:opacity-70 cursor-pointer'>
                        <X className='w-3 h-3' />
                      </button>
                    </span>
                  ))}
                  {extractingAttachments && <span className='text-xs text-gray-500 dark:text-gray-400 animate-pulse'>Extraction JSON Claraverse en cours...</span>}
                </div>
              )}

              <div className='rounded-2xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800/70 p-2.5 shadow-xs focus-within:ring-2 focus-within:ring-[#6b1102]/30 focus-within:border-[#6b1102]'>
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  rows={2}
                  placeholder="Saisissez votre commande d'audit ou sélectionnez via Démarrer... (Entrée pour envoyer)"
                  className='w-full resize-none bg-transparent text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none px-1.5'
                />

                <div className='flex items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/60 mt-1'>
                  <div className='flex items-center gap-2 flex-wrap'>
                    <DemarrerMenu onInsertCommand={handleInsertCommand} disabled={sending} />

                    <button type='button' onClick={() => setApiKeysOpen(true)} className='flex items-center gap-1.5 px-3 py-2 rounded-full text-sm font-medium bg-gray-100/80 dark:bg-gray-800/80 text-gray-700 dark:text-gray-300 hover:bg-[#6b1102]/10 hover:text-[#6b1102] transition-colors cursor-pointer' title='Configurer mes clés API SaaS'>
                      <KeyRound className='w-4 h-4' />
                      <span>Clés API</span>
                    </button>

                    <label className='flex items-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer' title='Joindre un document (Word, Excel, PDF, CSV, TXT, JSON)'>
                      <Paperclip className='w-4 h-4' />
                      <input type='file' accept='.xlsx,.xls,.xlsm,.ods,.csv,.doc,.docx,.rtf,.pdf,.txt,.md,.json' multiple className='hidden' onChange={(e) => void handleAttachmentPick(e)} />
                    </label>
                  </div>

                  <button type='button' onClick={() => void handleSendMessage()} disabled={!inputValue.trim() || sending || extractingAttachments} className='inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6b1102] hover:bg-[#8b2112] disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer'>
                    <Send className='w-4 h-4' />
                    <span>Envoyer</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {user && <ApiKeysModal isOpen={apiKeysOpen} user={user} onClose={() => setApiKeysOpen(false)} onUserUpdated={(updated) => setUser(updated)} />}
      <TemplateChatContextMenu />
    </div>
  );
};

export default App;
