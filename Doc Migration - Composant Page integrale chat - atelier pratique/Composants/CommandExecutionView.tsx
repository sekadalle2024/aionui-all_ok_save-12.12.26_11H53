import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import { GeneratedCommand } from '../utils/commandGenerator';
import { initializeScreenMode } from '../utils/screenManager';
import { BrandMark } from './BrandMark';
import DemarrerMenu from './DemarrerMenu';
import { MarkdownMessage } from './MarkdownMessage';
import ScreenSelector from './ScreenSelector';

export interface ExecutionChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  metadata?: {
    format?: string;
    caseName?: string;
    routeKey?: string;
    endpoint?: string;
  };
}

interface CommandExecutionViewProps {
  commands: GeneratedCommand[];
  n8nBaseUrl: string;
  isDark: boolean;
  onBackToCommands: () => void;
}

function formatClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const CommandExecutionView: React.FC<CommandExecutionViewProps> = ({
  commands,
  n8nBaseUrl,
  isDark,
  onBackToCommands,
}) => {
  const [messages, setMessages] = useState<ExecutionChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedCmdIdx, setCopiedCmdIdx] = useState<number | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    initializeScreenMode();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleInsertCommand = (command: string) => {
    setInput((prev) => (prev.trim() ? `${prev.trim()}\n${command}` : command));
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  const handleCopyCommand = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmdIdx(idx);
      setTimeout(() => setCopiedCmdIdx(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyMessage = async (msg: ExecutionChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: ExecutionChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const response = await fetch('/api/n8n/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          baseUrl: n8nBaseUrl,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        content?: string;
        message?: string;
        metadata?: ExecutionChatMessage['metadata'];
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.message || `Erreur HTTP ${response.status}`);
      }

      const assistantMsg: ExecutionChatMessage = {
        id: `ast_${Date.now()}`,
        role: 'assistant',
        content: data.content || 'Aucune donnée renvoyée par n8n.',
        createdAt: Date.now(),
        metadata: data.metadata,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'Erreur lors de l’exécution n8n';
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: `⚠️ **Erreur d'exécution :** ${detail}`,
          createdAt: Date.now(),
          metadata: { format: 'error' },
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-190px)] lg:min-h-[620px] lg:flex-row">
      {/* PARTIE 1 (1/4 de l'écran) : Commandes générées à copier / coller */}
      <aside className="flex w-full shrink-0 flex-col rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:w-1/4 lg:min-w-[270px] lg:max-w-[360px]">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div>
            <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Commandes à exécuter
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Copiez ou collez dans la zone de chat
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToCommands}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Retour</span>
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {commands.map((step, idx) => (
            <div
              key={`${step.stepId}-${idx}`}
              className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
                <span className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Étape {idx + 1} · {step.title}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand(step.commandText, idx)}
                    title="Copier la commande"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                  >
                    {copiedCmdIdx === idx ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertCommand(step.commandText)}
                    title="Coller directement dans la zone de saisie du chat"
                    className="inline-flex items-center gap-1 rounded-md bg-[#7B1E3A] px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#64162e] cursor-pointer"
                  >
                    <ArrowDownToLine className="h-3 w-3" />
                    <span>Coller</span>
                  </button>
                </div>
              </div>
              <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-zinc-800 whitespace-pre-wrap dark:text-zinc-200">
                {step.commandText}
              </pre>
            </div>
          ))}
        </div>
      </aside>

      {/* COLONNE PRINCIPALE (3/4 restants = Partie 3 Tables/Chat 2/4 + Partie 2 Zone de saisie 1/4) */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* PARTIE 3 (2/4 de l'écran) : Fil de discussion & Tables générées (Formatage data Types 1-5) */}
        <section className="flex min-h-[340px] flex-1 flex-col rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#7B1E3A] dark:text-[#ff8fa8]" />
              <h2 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Simulation du chat E-Audit & Tables générées
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <ScreenSelector showLabel={false} />
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Vider le fil du chat"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Effacer</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <div
              data-widescreen-target="container"
              className="mx-auto max-w-4xl space-y-5"
            >
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <BrandMark size="lg" />
                  <h3 className="mt-4 font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    Prêt pour l’exécution de vos commandes
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Cliquez sur <strong>Coller</strong> dans le panneau de gauche ou utilisez le menu{' '}
                    <strong>Démarrer</strong> ci-dessous pour générer vos tableaux structurés (Types 1 à 5). Faites un{' '}
                    <strong>clic droit</strong> sur n’importe quelle table générée pour modifier cellules/lignes/colonnes, importer ou exporter.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[#7B1E3A] px-4 py-3 font-mono text-xs leading-relaxed text-white whitespace-pre-wrap shadow-xs">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      data-execution-msg-id={msg.id}
                      className="flex items-start gap-3"
                    >
                      <BrandMark size="sm" className="mt-1" />
                      <div
                        data-widescreen-target="bubble"
                        className="min-w-0 flex-1"
                      >
                        <div
                          data-widescreen-target="bubble-inner"
                          className="rounded-2xl rounded-tl-sm border border-zinc-200 bg-zinc-50/50 px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-950/50"
                        >
                          <MarkdownMessage
                            content={msg.content}
                            isDark={isDark}
                          />

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 pt-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                            <span className="font-mono">
                              {formatClock(msg.createdAt)}
                              {msg.metadata?.caseName
                                ? ` · ${msg.metadata.caseName}`
                                : ''}
                              {msg.metadata?.routeKey
                                ? ` (${msg.metadata.routeKey})`
                                : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Copié</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copier brut</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-start gap-3">
                  <BrandMark size="sm" className="mt-1" />
                  <div className="inline-flex items-center gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#7B1E3A] dark:text-[#ff8fa8]" />
                    <span>Exécution du workflow n8n en cours…</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        </section>

        {/* PARTIE 2 (1/4 de l'écran) : Zone de saisie du chat + Bouton Menu Démarrer */}
        <section className="shrink-0 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <textarea
            ref={textareaRef}
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Saisissez votre commande d’audit ou sélectionnez via Démarrer... (Entrée pour envoyer)"
            className="w-full resize-none bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <DemarrerMenu
                onInsertCommand={handleInsertCommand}
                disabled={sending}
              />
            </div>
            <button
              type="button"
              disabled={!input.trim() || sending}
              onClick={() => void handleSend()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1E3A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#64162e] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Envoyer</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
