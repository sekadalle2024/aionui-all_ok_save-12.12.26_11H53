import type { AdminOverviewResponse, ClientStatus, ClientUser, RegistrationMode, SaasSoftwareInfo, StoredConversation, StoredMessage, WorkflowType } from './types';

const TOKEN_STORAGE_KEY = 'eaudit_token';
const ADMIN_TOKEN_STORAGE_KEY = 'eaudit_admin_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getStoredAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const adminToken = getStoredAdminToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (adminToken) {
    headers.set('x-admin-token', adminToken);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Erreur serveur (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const message = typeof data.message === 'string' ? data.message : `Erreur HTTP ${res.status}`;
    throw new Error(message);
  }

  return data as T;
}

export const authApi = {
  async me(): Promise<{ success: boolean; user?: ClientUser }> {
    try {
      return await apiFetch<{ success: boolean; user: ClientUser }>('/api/auth/user');
    } catch {
      return { success: false };
    }
  },

  async login(payload: { username: string; password: string; remember?: boolean }): Promise<{ success: boolean; token: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; user: ClientUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredToken(data.token);
    return data;
  },

  async register(payload: { username: string; password: string; nom?: string; prenom?: string; email?: string }): Promise<{ success: boolean; token: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; user: ClientUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredToken(data.token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
      setStoredAdminToken(null);
    }
  },

  async adminAccess(password: string): Promise<{ success: boolean; token: string; adminToken: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; adminToken: string; user: ClientUser }>('/api/auth/admin-access', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (data.token) setStoredToken(data.token);
    if (data.adminToken) setStoredAdminToken(data.adminToken);
    return data;
  },
};

export const clientApi = {
  getSubscriptions(): Promise<{ success: boolean; softwares: SaasSoftwareInfo[]; user: ClientUser }> {
    return apiFetch('/api/client/subscriptions');
  },

  updateApiKeys(payload: { softwareId?: string; apiKey?: string; apiKeys?: Record<string, string> }): Promise<{ success: boolean; softwares: SaasSoftwareInfo[]; user: ClientUser }> {
    return apiFetch('/api/client/api-keys', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};

export const adminApi = {
  async unlock(password: string): Promise<{ success: boolean; adminToken: string }> {
    const data = await apiFetch<{ success: boolean; adminToken: string }>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (data.adminToken) setStoredAdminToken(data.adminToken);
    return data;
  },

  getOverview(): Promise<AdminOverviewResponse> {
    return apiFetch('/api/admin/overview');
  },

  updateSettings(registrationMode: RegistrationMode): Promise<{ success: boolean; registrationMode: RegistrationMode }> {
    return apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ registrationMode }),
    });
  },

  createClient(payload: { nom?: string; prenom?: string; email?: string; username: string; password: string; status?: ClientStatus }): Promise<{ success: boolean; clientId: string }> {
    return apiFetch('/api/admin/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateClientStatus(userId: string, status: ClientStatus): Promise<{ success: boolean; status: ClientStatus }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  bulkUpdateStatus(userIds: string[], status: ClientStatus): Promise<{ success: boolean; updatedCount: number; status: ClientStatus }> {
    return apiFetch('/api/admin/clients/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ userIds, status }),
    });
  },

  updateClientPassword(userId: string, password: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    });
  },

  addSubscription(userId: string, payload: { softwareId: string; debutAbonnement: string; finAbonnement: string; apiKey?: string }): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  bulkAddSubscriptions(payload: { userIds: string[]; softwareId: string; debutAbonnement: string; finAbonnement: string; apiKey?: string }): Promise<{ success: boolean; updatedCount: number }> {
    return apiFetch('/api/admin/clients/bulk-subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSubscription(userId: string, subId: string, payload: { debutAbonnement?: string; finAbonnement?: string; apiKey?: string }): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteSubscription(userId: string, subId: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'DELETE',
    });
  },
};

export interface SendMessageResponse {
  success: boolean;
  pending: boolean;
  jobId?: string;
  userMessage: StoredMessage;
  assistantMessage?: StoredMessage;
  conversation: StoredConversation;
}

export interface JobStatusResponse {
  success: boolean;
  status: 'pending' | 'completed';
  userMessage: StoredMessage;
  assistantMessage?: StoredMessage;
  conversation: StoredConversation;
}

export const chatApi = {
  listConversations(): Promise<{ success: boolean; conversations: StoredConversation[] }> {
    return apiFetch('/api/conversations');
  },

  createConversation(payload: { name?: string; type: WorkflowType }): Promise<{ success: boolean; conversation: StoredConversation }> {
    return apiFetch('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getConversation(id: string): Promise<{ success: boolean; conversation: StoredConversation; messages: StoredMessage[] }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(id)}`);
  },

  deleteConversation(id: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  appendMessage(conversationId: string, payload: { role?: 'user' | 'assistant'; content: string; metadata?: Record<string, unknown> }): Promise<{ success: boolean; message: StoredMessage; conversation: StoredConversation }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  patchMessage(conversationId: string, messageId: string, payload: { content?: string; metadataPatch?: Record<string, unknown> }): Promise<{ success: boolean; message: StoredMessage }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteMessage(conversationId: string, messageId: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    });
  },

  sendMessage(conversationId: string, payload: { content: string; attachments?: unknown[]; softwareId?: string }): Promise<SendMessageResponse> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/send`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getJobStatus(conversationId: string, jobId: string): Promise<JobStatusResponse> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/jobs/${encodeURIComponent(jobId)}`);
  },

  extractAttachments(files: Array<{ name: string; filename?: string; mimeType?: string; base64Content?: string; textContent?: string }>): Promise<{ success: boolean; attachments: import('./types').ClaraAttachmentPayload[] }> {
    return apiFetch('/api/attachments/extract', {
      method: 'POST',
      body: JSON.stringify({ files }),
    });
  },
};
