import {
  DEFAULT_ENTRY_TAGS,
  GUESTBOOK_MOODS,
  SEED_ENTRIES,
  SEED_GUESTBOOK,
  SEED_OPTICS,
  type AlbumItem,
  type Entry,
  type EntryBucket,
  type EntryTag,
  type GuestbookItem,
  type OpticItem,
  type RevisionSummary,
  type UpdateItem,
} from './seed-data';

export { DEFAULT_ENTRY_TAGS, GUESTBOOK_MOODS };

export type {
  AlbumItem,
  Entry,
  EntryBucket,
  EntryTag,
  GuestbookItem,
  OpticItem,
  RevisionSummary,
  UpdateItem,
};

export type MediaSlotValue =
  | 'portrait'
  | 'right-wing'
  | 'seam-thumb'
  | 'article-figure'
  | 'optics-gallery';

export interface AdminEntryInput {
  slug: string;
  title: string;
  bucket: EntryBucket;
  tag: EntryTag;
  summary: string;
  body_md: string;
  cover_url?: string | null;
  overhang_feature: 0 | 1;
  draft: 0 | 1;
}

export interface HealthProbeResult {
  ok: boolean;
  rttMs: number | null;
  uptimeS: number | null;
}

export interface ClientStatus {
  source: 'seed' | 'live';
  offlineBanner: string | null;
}

const clientStatus: ClientStatus = {
  source: 'seed',
  offlineBanner: null,
};

const statusListeners = new Set<(status: ClientStatus) => void>();

function notifyStatus(): void {
  const snapshot = { ...clientStatus };
  for (const listener of statusListeners) {
    listener(snapshot);
  }
}

function markLive(): void {
  if (clientStatus.source === 'live' && clientStatus.offlineBanner === null) {
    return;
  }
  clientStatus.source = 'live';
  clientStatus.offlineBanner = null;
  notifyStatus();
}

function markOffline(): void {
  const banner = 'API OFFLINE ▪ CACHED VIEW';
  if (clientStatus.source === 'seed' && clientStatus.offlineBanner === banner) {
    return;
  }
  clientStatus.source = 'seed';
  clientStatus.offlineBanner = banner;
  notifyStatus();
}

export function getClientStatus(): ClientStatus {
  return { ...clientStatus };
}

export function onClientStatusChange(
  listener: (status: ClientStatus) => void,
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function normalizeEntry(raw: Partial<Entry> & Record<string, unknown>): Entry {
  return {
    id: String(raw.id ?? ''),
    slug: String(raw.slug ?? ''),
    title: String(raw.title ?? ''),
    bucket: raw.bucket === 'projects' ? 'projects' : 'writing',
    tag: String(raw.tag ?? 'TECH').trim().toUpperCase() || 'TECH',
    summary: String(raw.summary ?? ''),
    body_md: String(raw.body_md ?? ''),
    cover_url:
      typeof raw.cover_url === 'string' && raw.cover_url.length > 0
        ? raw.cover_url
        : null,
    specs: raw.specs as Record<string, string> | undefined,
    revisions: Array.isArray(raw.revisions)
      ? (raw.revisions as RevisionSummary[])
      : undefined,
    overhang_feature: Number(raw.overhang_feature) === 1 ? 1 : 0,
    draft: Number(raw.draft) === 1 ? 1 : 0,
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
  };
}

function normalizeOptic(raw: Record<string, unknown>): OpticItem {
  const width = Number(raw.width ?? 0);
  const height = Number(raw.height ?? 0);
  const sizeBytes = Number(raw.size_bytes ?? 0);
  const filename = typeof raw.filename === 'string' ? raw.filename : undefined;
  const captionRaw = typeof raw.caption === 'string' ? raw.caption.trim() : '';
  const hoverText =
    typeof raw.hover_text === 'string' ? raw.hover_text.trim() : '';
  const sizeKb = sizeBytes > 0 ? Math.max(1, Math.round(sizeBytes / 1024)) : null;

  return {
    id: String(raw.id ?? ''),
    filename,
    url: String(raw.url ?? (filename ? `/uploads/${filename}` : '')),
    slot: (raw.slot as MediaSlotValue) ?? 'optics-gallery',
    width,
    height,
    size_bytes: sizeBytes || undefined,
    caption: captionRaw || filename || 'ARCHIVAL OPTIC',
    hover_text: hoverText,
    location:
      hoverText ||
      (typeof raw.location === 'string' && raw.location.length > 0
        ? raw.location
        : `${width}×${height} WEBP${sizeKb ? ` ▪ ${sizeKb}KB` : ''}`),
    album_id: typeof raw.album_id === 'string' ? raw.album_id : null,
    album_slug: typeof raw.album_slug === 'string' ? raw.album_slug : null,
    album_title: typeof raw.album_title === 'string' ? raw.album_title : null,
    entry_id: typeof raw.entry_id === 'string' ? raw.entry_id : null,
    entry_slug: typeof raw.entry_slug === 'string' ? raw.entry_slug : null,
    entry_title: typeof raw.entry_title === 'string' ? raw.entry_title : null,
    created_at: String(raw.created_at ?? ''),
  };
}

function normalizeAlbum(raw: Record<string, unknown>): AlbumItem {
  return {
    id: String(raw.id ?? ''),
    slug: String(raw.slug ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    created_at: String(raw.created_at ?? ''),
    media_count: Number(raw.media_count ?? 0),
    cover_url:
      typeof raw.cover_url === 'string' && raw.cover_url.length > 0
        ? raw.cover_url
        : null,
  };
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 3000,
): Promise<{ status: number; data: T }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) {
      throw new Error(`non-json response (${res.status})`);
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function probeHealth(): Promise<HealthProbeResult> {
  const t0 = performance.now();
  try {
    const { status, data } = await fetchJson<{
      status?: string;
      uptime_s?: number;
      db_ok?: boolean;
    }>('/api/health', { cache: 'no-store' }, 1500);

    if (status === 200 && data?.status === 'ok') {
      markLive();
      return {
        ok: true,
        rttMs: Math.max(1, Math.round(performance.now() - t0)),
        uptimeS: typeof data.uptime_s === 'number' ? data.uptime_s : null,
      };
    }
    markOffline();
    return { ok: false, rttMs: null, uptimeS: null };
  } catch {
    markOffline();
    return { ok: false, rttMs: null, uptimeS: null };
  }
}

export async function fetchEntries(params?: {
  bucket?: EntryBucket;
  tag?: EntryTag | 'ALL';
}): Promise<Entry[]> {
  try {
    const qs = new URLSearchParams();
    if (params?.bucket) qs.set('bucket', params.bucket);
    if (params?.tag && params.tag !== 'ALL') qs.set('tag', params.tag);
    const query = qs.toString();
    const { status, data } = await fetchJson<Array<Record<string, unknown>>>(
      `/api/entries${query ? `?${query}` : ''}`,
      { cache: 'no-store' },
    );
    if (status === 200 && Array.isArray(data)) {
      markLive();
      return data.map(normalizeEntry);
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    let items = SEED_ENTRIES.filter((entry) => entry.draft === 0);
    if (params?.bucket) {
      items = items.filter((entry) => entry.bucket === params.bucket);
    }
    if (params?.tag && params.tag !== 'ALL') {
      items = items.filter((entry) => entry.tag === params.tag);
    }
    return items.slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
}

export async function fetchEntryBySlug(slug: string): Promise<Entry | null> {
  try {
    const { status, data } = await fetchJson<Record<string, unknown>>(
      `/api/entries/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (status === 200) {
      markLive();
      return normalizeEntry(data);
    }
    if (status === 404) {
      markLive();
      return null;
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    const found = SEED_ENTRIES.find(
      (entry) => entry.slug === slug && entry.draft === 0,
    );
    return found ?? null;
  }
}

export async function fetchUpdates(limit = 15): Promise<UpdateItem[]> {
  try {
    const { status, data } = await fetchJson<UpdateItem[]>(
      `/api/updates?limit=${encodeURIComponent(String(limit))}`,
      { cache: 'no-store' },
    );
    if (status === 200 && Array.isArray(data)) {
      markLive();
      return data;
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    return SEED_ENTRIES.filter((entry) => entry.draft === 0)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((entry) => ({
        id: entry.id,
        slug: entry.slug,
        title: entry.title,
        bucket: entry.bucket,
        tag: entry.tag,
        date: entry.created_at.slice(0, 10).replace(/-/g, '.'),
      }));
  }
}

export async function fetchOptics(): Promise<OpticItem[]> {
  try {
    const { status, data } = await fetchJson<Array<Record<string, unknown>>>(
      '/api/optics',
      { cache: 'no-store' },
    );
    if (status === 200 && Array.isArray(data)) {
      markLive();
      const liveItems = data.map(normalizeOptic);

      // Preserve Home portraits & OPTICS highlight strip if DB has no uploads in those slots yet
      const hasPortrait = liveItems.some((item) => item.slot === 'portrait');
      const hasRightWing = liveItems.some((item) => item.slot === 'right-wing');
      const seamCount = liveItems.filter((item) => item.slot === 'seam-thumb').length;

      const supplemented = [...liveItems];
      if (!hasPortrait && !hasRightWing) {
        const seedPortraits = SEED_OPTICS.filter((item) => item.slot === 'portrait');
        supplemented.push(...seedPortraits);
      }
      if (seamCount < 3) {
        const seedThumbs = SEED_OPTICS.filter((item) => item.slot === 'seam-thumb');
        supplemented.push(...seedThumbs.slice(0, 3 - seamCount));
      }
      return supplemented;
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    return SEED_OPTICS.slice();
  }
}

export async function fetchAlbums(): Promise<AlbumItem[]> {
  try {
    const { status, data } = await fetchJson<Array<Record<string, unknown>>>(
      '/api/albums',
      { cache: 'no-store' },
    );
    if (status === 200 && Array.isArray(data)) {
      markLive();
      return data.map(normalizeAlbum);
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    return [];
  }
}

export async function fetchVisits(): Promise<number | null> {
  try {
    const { status, data } = await fetchJson<{ visits?: number }>(
      '/api/visits',
      { cache: 'no-store' },
      2500,
    );
    if (status === 200 && typeof data?.visits === 'number') {
      markLive();
      return data.visits;
    }
    return null;
  } catch {
    return null;
  }
}

export async function recordVisitHit(): Promise<number | null> {
  try {
    const { status, data } = await fetchJson<{ visits?: number }>(
      '/api/visits/hit',
      { method: 'POST', cache: 'no-store' },
      2500,
    );
    if (status === 200 && typeof data?.visits === 'number') {
      markLive();
      return data.visits;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeGuestbookItem(raw: Record<string, unknown>): GuestbookItem {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    message: String(raw.message ?? ''),
    mood: String(raw.mood ?? 'SIGNAL').toUpperCase(),
    site_url:
      typeof raw.site_url === 'string' && raw.site_url.length > 0
        ? raw.site_url
        : null,
    created_at: String(raw.created_at ?? ''),
  };
}

export async function fetchGuestbook(limit = 50): Promise<GuestbookItem[]> {
  try {
    const { status, data } = await fetchJson<Array<Record<string, unknown>>>(
      `/api/guestbook?limit=${encodeURIComponent(String(limit))}`,
      { cache: 'no-store' },
    );
    if (status === 200 && Array.isArray(data)) {
      markLive();
      return data.map(normalizeGuestbookItem);
    }
    throw new Error(`HTTP ${status}`);
  } catch {
    markOffline();
    return SEED_GUESTBOOK.slice();
  }
}

export async function postGuestbookEntry(input: {
  name: string;
  message: string;
  mood: string;
  site_url?: string;
  trap?: string;
}): Promise<GuestbookItem> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    '/api/guestbook',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
    5000,
  );
  if (status !== 201) {
    throw new Error(String(data?.error ?? `Transmission failed (${status})`));
  }
  markLive();
  return normalizeGuestbookItem(data);
}

// ============================================================================
// ADMIN STUDIO ENDPOINTS (/api/auth/* & /api/admin/*)
// ============================================================================

export async function authMe(): Promise<boolean> {
  try {
    const { status, data } = await fetchJson<{ authenticated?: boolean }>(
      '/api/auth/me',
      { credentials: 'same-origin', cache: 'no-store' },
      2500,
    );
    markLive();
    return status === 200 && Boolean(data?.authenticated);
  } catch {
    markOffline();
    throw new Error('CMS API unreachable');
  }
}

export async function authLogin(
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  const { status, data } = await fetchJson<{
    authenticated?: boolean;
    error?: string;
  }>('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });

  markLive();
  if (status === 200 && data?.authenticated) {
    return { ok: true };
  }
  return { ok: false, error: data?.error ?? `Authentication failed (${status})` };
}

export async function authLogout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}

export async function adminListEntries(): Promise<Entry[]> {
  const { status, data } = await fetchJson<
    Array<Record<string, unknown>> | { error?: string }
  >('/api/admin/entries', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200 || !Array.isArray(data)) {
    throw new Error((data as { error?: string })?.error ?? `HTTP ${status}`);
  }
  return data.map(normalizeEntry);
}

export async function adminGetEntry(id: string): Promise<Entry> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    `/api/admin/entries/${encodeURIComponent(id)}`,
    { credentials: 'same-origin', cache: 'no-store' },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(String(data?.error ?? `HTTP ${status}`));
  }
  return normalizeEntry(data);
}

export async function adminCreateEntry(input: AdminEntryInput): Promise<Entry> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    '/api/admin/entries',
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 201) {
    throw new Error(String(data?.error ?? `Failed to create entry (${status})`));
  }
  return normalizeEntry(data);
}

export async function adminUpdateEntry(
  id: string,
  input: AdminEntryInput,
): Promise<Entry> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    `/api/admin/entries/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(String(data?.error ?? `Failed to update entry (${status})`));
  }
  return normalizeEntry(data);
}

export async function adminDeleteEntry(id: string): Promise<void> {
  const { status, data } = await fetchJson<{ error?: string }>(
    `/api/admin/entries/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(data?.error ?? `Failed to delete entry (${status})`);
  }
}

export async function adminListMedia(): Promise<OpticItem[]> {
  const { status, data } = await fetchJson<
    Array<Record<string, unknown>> | { error?: string }
  >('/api/admin/media', { credentials: 'same-origin', cache: 'no-store' });
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200 || !Array.isArray(data)) {
    throw new Error(`Failed to load media (${status})`);
  }
  return data.map(normalizeOptic);
}

export async function adminUploadMedia(
  file: File,
  slot: MediaSlotValue,
  caption: string,
  hoverText = '',
  group?: { album_id?: string | null; entry_id?: string | null },
): Promise<OpticItem> {
  const form = new FormData();
  form.append('slot', slot);
  form.append('caption', caption);
  form.append('hover_text', hoverText);
  if (group?.album_id) form.append('album_id', group.album_id);
  else if (group?.entry_id) form.append('entry_id', group.entry_id);
  form.append('file', file);

  const { status, data } = await fetchJson<Record<string, unknown>>(
    '/api/admin/media',
    {
      method: 'POST',
      credentials: 'same-origin',
      body: form,
    },
    15000,
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 201) {
    throw new Error(String(data?.error ?? `Upload failed (${status})`));
  }
  return normalizeOptic(data);
}

export async function adminUpdateMedia(
  id: string,
  input: {
    slot: MediaSlotValue;
    caption: string;
    hover_text: string;
    album_id?: string | null;
    entry_id?: string | null;
  },
): Promise<OpticItem> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    `/api/admin/media/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(String(data?.error ?? `Update failed (${status})`));
  }
  return normalizeOptic(data);
}

export async function adminDeleteMedia(id: string): Promise<void> {
  const { status, data } = await fetchJson<{ error?: string }>(
    `/api/admin/media/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(data?.error ?? `Delete failed (${status})`);
  }
}

export async function adminListAlbums(): Promise<AlbumItem[]> {
  const { status, data } = await fetchJson<
    Array<Record<string, unknown>> | { error?: string }
  >('/api/admin/albums', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200 || !Array.isArray(data)) {
    throw new Error(`Failed to load albums (${status})`);
  }
  return data.map(normalizeAlbum);
}

export async function adminCreateAlbum(input: {
  title: string;
  description?: string;
}): Promise<AlbumItem> {
  const { status, data } = await fetchJson<Record<string, unknown>>(
    '/api/admin/albums',
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 201) {
    throw new Error(String(data?.error ?? `Failed to create album (${status})`));
  }
  return normalizeAlbum(data);
}

export async function adminDeleteAlbum(id: string): Promise<void> {
  const { status, data } = await fetchJson<{ error?: string }>(
    `/api/admin/albums/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(data?.error ?? `Failed to delete album (${status})`);
  }
}

export async function adminListGuestbook(): Promise<GuestbookItem[]> {
  const { status, data } = await fetchJson<
    Array<Record<string, unknown>> | { error?: string }
  >('/api/admin/guestbook', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200 || !Array.isArray(data)) {
    throw new Error(`Failed to load guestbook (${status})`);
  }
  return data.map(normalizeGuestbookItem);
}

export async function adminDeleteGuestbook(id: string): Promise<void> {
  const { status, data } = await fetchJson<{ error?: string }>(
    `/api/admin/guestbook/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  );
  if (status === 401) throw new Error('SESSION EXPIRED');
  if (status !== 200) {
    throw new Error(data?.error ?? `Failed to delete entry (${status})`);
  }
}
