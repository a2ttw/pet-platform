const BASE = '/api/v1';

interface Session {
  accessToken: string;
  refreshToken: string;
}

let session: Session | null = (() => {
  try {
    const raw = localStorage.getItem('pet-session');
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
})();

export const auth = {
  get session() {
    return session;
  },
  set(next: Session | null) {
    session = next;
    if (next) localStorage.setItem('pet-session', JSON.stringify(next));
    else localStorage.removeItem('pet-session');
  },
};

let refreshing: Promise<void> | null = null;

const tokenExpiresAt = (token: string): number => {
  try {
    const raw = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '='))) as { exp?: number };
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
};

async function refreshSession(): Promise<void> {
  if (!session) return;
  if (!refreshing) {
    refreshing = (async () => {
      if (!session) return;
      const response = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      if (response.ok) {
        const data = (await response.json()) as { accessToken: string };
        auth.set({ ...session, accessToken: data.accessToken });
      } else {
        auth.set(null);
      }
    })().finally(() => { refreshing = null; });
  }
  await refreshing;
}

async function rawFetch(path: string, options: RequestInit = {}, retry = true): Promise<Response> {
  // Обновляем просроченный токен до запроса, чтобы не получать 401 в консоли.
  if (session && tokenExpiresAt(session.accessToken) < Date.now() + 30_000) await refreshSession();
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`);

  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  if (response.status === 401 && retry && session) {
    await refreshSession();
    if (session) return rawFetch(path, options, false);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Ошибка ${response.status}`);
  }
  return response;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await rawFetch(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Возвращает массив вместе с метаданными пагинации из заголовков ответа. */
export async function apiPaged<T>(path: string, options: RequestInit = {}): Promise<Paged<T>> {
  const response = await rawFetch(path, options);
  const items = (await response.json()) as T;
  const query = new URL(path, 'http://localhost').searchParams;
  const total = Number(response.headers.get('X-Total-Count') ?? (items as unknown as unknown[]).length);
  const page = Number(response.headers.get('X-Page') ?? query.get('page') ?? 1);
  const limit = Number(response.headers.get('X-Page-Size') ?? query.get('limit') ?? 20);
  const pages = Number(response.headers.get('X-Total-Pages') ?? Math.max(1, Math.ceil(total / limit)));
  return { items, total, page, limit, pages };
}

const pageParams = (page = 1, limit = 20) => `page=${page}&limit=${limit}`;

export const endpoints = {
  login: (email: string, password: string) =>
    api<{ accessToken: string; refreshToken: string; user: { name: string; role: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, name: string, consent: boolean) =>
    api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, consent }),
    }),
  me: () => api<{ id: string; name: string; email: string; role: string }>('/auth/me'),
  pets: (page = 1, limit = 12) => apiPaged<Pet[]>(`/pets?${pageParams(page, limit)}`),
  createPet: (data: Record<string, unknown>) => api<Pet>('/pets', { method: 'POST', body: JSON.stringify(data) }),
  updatePet: (id: string, data: Record<string, unknown>) =>
    api<Pet>(`/pets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  catalog: (params: URLSearchParams) => api<CatalogPage>(`/catalog?${params.toString()}`),
  publicPet: (id: string) => api<PublicPet>(`/catalog/${id}`),
  queue: (page = 1, limit = 12) => apiPaged<Listing[]>(`/moderation/queue?${pageParams(page, limit)}`),
  moderate: (id: string, decision: string, reason?: string) =>
    api(`/moderation/listings/${id}`, { method: 'PATCH', body: JSON.stringify({ decision, reason }) }),
  resetPassword: (token: string, password: string) =>
    api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),

  dictionaries: () => api<Dictionaries>('/dictionaries'),
  uploadFile: (kind: 'photo' | 'document', file: File, extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file);
    Object.entries(extra).forEach(([key, value]) => form.append(key, value));
    return api<UploadedFile>('/files/upload', { method: 'POST', body: form });
  },
  publishPet: (petId: string) => api(`/pets/${petId}/publish`, { method: 'POST' }),
  deletePet: (petId: string) => api(`/pets/${petId}`, { method: 'DELETE' }),
  addComment: (petId: string, text: string) =>
    api(`/pets/${petId}/comments`, { method: 'POST', body: JSON.stringify({ text }) }),
  addPhoto: (petId: string, fileId: string, sortOrder: number, isMain = false) =>
    api(`/pets/${petId}/photos`, { method: 'POST', body: JSON.stringify({ fileId, sortOrder, isMain }) }),
  setMainPhoto: (petId: string, photoId: string) =>
    api(`/pets/${petId}/photos/${photoId}/main`, { method: 'PATCH' }),
  deletePhoto: (petId: string, photoId: string) => api(`/pets/${petId}/photos/${photoId}`, { method: 'DELETE' }),
  deleteDocument: (petId: string, docId: string) => api(`/pets/${petId}/documents/${docId}`, { method: 'DELETE' }),
  addDocument: (petId: string, data: { fileId: string; docTypeId: string; docNumber: string; issuedAt?: string; organization?: string }) =>
    api(`/pets/${petId}/documents`, { method: 'POST', body: JSON.stringify(data) }),
  fileViewToken: (fileId: string) => api<{ token: string }>(`/files/${fileId}/view-token`, { method: 'POST' }),
  setVerification: (petId: string, flags: Record<string, string>) =>
    api(`/moderation/pets/${petId}/verification`, { method: 'PATCH', body: JSON.stringify(flags) }),
  moderatePhoto: (id: string, status: 'CONFIRMED' | 'REJECTED') =>
    api(`/moderation/photos/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  moderateDocument: (id: string, status: 'CONFIRMED' | 'REJECTED') =>
    api(`/moderation/documents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  wsToken: () => api<{ token: string }>('/auth/ws-token', { method: 'POST' }),
  dialogsAll: () => api<Dialog[]>('/dialogs?limit=100'),
  createDialog: (participantId: string) =>
    api<{ id: string }>('/dialogs', { method: 'POST', body: JSON.stringify({ participantId }) }),
  messages: (dialogId: string) => api<ChatMessage[]>(`/dialogs/${dialogId}/messages`),
  sendMessage: (dialogId: string, text: string) =>
    api(`/dialogs/${dialogId}/messages`, { method: 'POST', body: JSON.stringify({ text }) }),
  markDialogRead: (dialogId: string) => api(`/dialogs/${dialogId}/read`, { method: 'PATCH' }),

  notifications: (unreadOnly = false, page = 1, limit = 20) =>
    apiPaged<Notification[]>(`/notifications?unreadOnly=${unreadOnly}&${pageParams(page, limit)}`),
  readNotification: (id: string) => api(`/notifications/${id}/read`, { method: 'PATCH' }),
  readAllNotifications: () => api('/notifications/read-all', { method: 'PATCH' }),

  complaints: (status: 'open' | 'resolved' | 'all' = 'open', page = 1, limit = 12) =>
    apiPaged<Complaint[]>(`/complaints?status=${status}&${pageParams(page, limit)}`),
  createComplaint: (data: { reason: string; targetType: 'LISTING' | 'COMMENT' | 'USER'; targetId: string; text: string }) =>
    api('/complaints', { method: 'POST', body: JSON.stringify(data) }),
  resolveComplaint: (id: string, data: { decision: string; action: string; resolution: string }) =>
    api(`/complaints/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  adminPets: (page = 1, limit = 20) => apiPaged<Pet[]>(`/admin/pets?${pageParams(page, limit)}`),
  adminUsers: (page = 1, limit = 20) => apiPaged<AdminUser[]>(`/admin/users?${pageParams(page, limit)}`),
  adminAudit: (page = 1, limit = 20) => apiPaged<AuditEntry[]>(`/admin/audit?${pageParams(page, limit)}`),
  adminDictionary: (type: string) => api<DictionaryItem[]>(`/admin/dictionaries/${type}`),
  createDictionaryItem: (type: string, data: { name: string; speciesId?: string }) =>
    api(`/admin/dictionaries/${type}`, { method: 'POST', body: JSON.stringify(data) }),
  deleteDictionaryItem: (type: string, id: string) =>
    api(`/admin/dictionaries/${type}/${id}`, { method: 'DELETE' }),
  blockUser: (id: string, reason: string) =>
    api(`/moderation/users/${id}/block`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  unblockUser: (id: string) => api(`/moderation/users/${id}/unblock`, { method: 'PATCH' }),
};

export interface Pet {
  id: string;
  name: string;
  owner?: string;
  species: string;
  breed_id?: string;
  breed: string;
  region_id?: string;
  sex: string;
  listing_status: string | null;
  has_photo: boolean;
  has_documents: boolean;
  photo_id: string | null;
  photos: Array<{ id: string; fileId: string; main: boolean; sort: number; status: string }> | null;
  documents: Array<{ id: string; type: string; number: string; fileId: string; status: string }> | null;
  photo_status: string;
  document_status: string;
  moderation_status: string;
  vaccination_status: string;
  sterilization_status: string;
  training_status: string;
  birth_date: string | null;
  weight_kg: string | null;
  size_category: string | null;
  height_cm: number | null;
  body_length_cm: number | null;
  coat_type: string | null;
  color: string | null;
  is_vaccinated: boolean;
  is_sterilized: boolean;
  is_trained: boolean;
  description: string | null;
  microchip_number: string | null;
  pedigree_number: string | null;
  title: string | null;
  awards: string | null;
  health_notes: string | null;
  temperament: string | null;
  breeding_status: string | null;
  birth_place: string | null;
  breeder_name: string | null;
}
export interface CatalogItem {
  listing_id: string;
  pet_id: string;
  name: string;
  species: string;
  breed: string;
  region: string | null;
  color: string | null;
  sex: string;
  birth_date: string | null;
  photo_id: string | null;
}
export interface Paged<T> {
  items: T;
  total: number;
  page: number;
  limit: number;
  pages: number;
}
export interface CatalogPage {
  items: CatalogItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  hasNext: boolean;
  hasPrev: boolean;
  nextCursor: { publishedAt: string; id: string } | null;
}
export interface PublicPet {
  id: string;
  owner_id: string;
  listing_id: string;
  listing_title: string;
  has_photo: boolean;
  has_documents: boolean;
  name: string;
  species: string;
  breed: string;
  sex: string;
  birth_date: string | null;
  weight_kg: string | null;
  color: string | null;
  region: string | null;
  description: string | null;
  microchip_number: string | null;
  pedigree_number: string | null;
  title: string | null;
  awards: string | null;
  health_notes: string | null;
  temperament: string | null;
  breeding_status: string | null;
  birth_place: string | null;
  breeder_name: string | null;
  is_vaccinated: boolean;
  is_sterilized: boolean;
  is_trained: boolean;
  document_status: string;
  photo_status: string;
  moderation_status: string;
  checked_at: string | null;
  photos: Array<{ id: string; original_name: string }>;
  documents: Array<{ doc_type: string; status: string; doc_number: string; issued_at: string | null; organization: string | null; file_id: string }>;
  comments: Array<{ id: string; text: string; created_at: string; author: string }>;
}
export interface Listing {
  id: string;
  listing_title: string;
  status: string;
  created_at: string;
  pet_id: string;
  pet_name: string;
  breed: string;
  species: string;
  owner: string;
  region: string | null;
  sex: string;
  birth_date: string | null;
  weight_kg: string | number | null;
  size_category: string | null;
  height_cm: number | null;
  body_length_cm: number | null;
  coat_type: string | null;
  color: string | null;
  is_vaccinated: boolean;
  is_sterilized: boolean;
  is_trained: boolean;
  description: string | null;
  microchip_number: string | null;
  pedigree_number: string | null;
  title: string | null;
  awards: string | null;
  health_notes: string | null;
  temperament: string | null;
  breeding_status: string;
  birth_place: string | null;
  breeder_name: string | null;
  photo_status: string;
  document_status: string;
  moderation_status: string;
  vaccination_status: string;
  sterilization_status: string;
  training_status: string;
  photos: Array<{ photoId: string; fileId: string; sort: number; main: boolean }> | null;
  documents: Array<{ id: string; type: string; number: string; status: string; fileId: string }> | null;
}
export interface DictionaryItem {
  id: string;
  name: string;
  species_id?: string;
  species?: string;
  usage_count?: number;
  fixed?: boolean;
  value?: string;
  label?: string;
}
export interface Dictionaries {
  species: DictionaryItem[];
  breeds: DictionaryItem[];
  regions: DictionaryItem[];
  documentTypes: DictionaryItem[];
  complaintReasons: DictionaryItem[];
}
export interface UploadedFile { id: string; originalName: string; mimeType: string; sizeBytes: number; url: string }
export interface Dialog {
  id: string;
  created_at: string;
  last_message_at: string | null;
  interlocutor: string;
  interlocutor_id: string;
  last_message: string | null;
  unread: number;
}
export interface ChatMessage {
  id: string;
  text: string;
  sent_at: string;
  read_at: string | null;
  sender_id: string;
  sender: string;
}
export interface Notification {
  id: string;
  type: string;
  title: string;
  text: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}
export interface Complaint {
  id: string;
  reason: string;
  target_type: string;
  target_id: string;
  text: string;
  status: string;
  resolution: string | null;
  created_at: string;
  complainant: string;
  target_label: string | null;
  target_subject: string | null;
  target_status: string | null;
  target_pet_id: string | null;
}
export interface AdminUser {
  id: string;
  email: string;
  name: string;
  status: string;
  role: string;
  created_at: string;
  email_confirmed_at: string | null;
  blocked: boolean;
}
export interface AuditEntry {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: unknown;
  created_at: string;
  user: string;
}
