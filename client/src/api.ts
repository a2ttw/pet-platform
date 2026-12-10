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

export async function api<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`);

  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  if (response.status === 401 && retry && session) {
    const refreshed = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (refreshed.ok) {
      const data = (await refreshed.json()) as { accessToken: string };
      auth.set({ ...session, accessToken: data.accessToken });
      return api<T>(path, options, false);
    }
    auth.set(null);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Ошибка ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const endpoints = {
  login: (email: string, password: string) =>
    api<{ accessToken: string; refreshToken: string; user: { name: string; role: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, name: string) =>
    api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, consent: true }),
    }),
  me: () => api<{ name: string; email: string; role: string }>('/auth/me'),
  pets: () => api<Pet[]>('/pets'),
  createPet: (data: Record<string, unknown>) => api<Pet>('/pets', { method: 'POST', body: JSON.stringify(data) }),
  catalog: (params: URLSearchParams) => api<CatalogPage>(`/catalog?${params.toString()}`),
  publicPet: (id: string) => api<PublicPet>(`/catalog/${id}`),
  queue: () => api<Listing[]>('/moderation/queue'),
  moderate: (id: string, decision: string, reason?: string) =>
    api(`/moderation/listings/${id}`, { method: 'PATCH', body: JSON.stringify({ decision, reason }) }),
};

export interface Pet {
  id: string;
  name: string;
  species: string;
  breed: string;
  sex: string;
  color: string | null;
  listing_status: string | null;
  photo_status: string;
  document_status: string;
  moderation_status: string;
}
export interface CatalogItem {
  listing_id: string;
  pet_id: string;
  name: string;
  species: string;
  breed: string;
  region: string | null;
  color: string | null;
  photo_id: string | null;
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
  name: string;
  species: string;
  breed: string;
  description: string | null;
  document_status: string;
  photo_status: string;
  moderation_status: string;
  checked_at: string | null;
  photos: Array<{ id: string }>;
  documents: Array<{ doc_type: string; status: string }>;
}
export interface Listing {
  id: string;
  title: string;
  status: string;
  created_at: string;
  pet_name: string;
  owner: string;
}
