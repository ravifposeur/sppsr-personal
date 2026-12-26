export type EntryBucket = 'projects' | 'writing';
export type EntryTag = string;

export const DEFAULT_ENTRY_TAGS: readonly string[] = [
  'WEBSITE',
  'BACKEND',
  'SYSTEMS',
  'INFRA',
  'TOOL',
  'CLI',
  'FULLSTACK',
  'API',
  'TECH',
  'ESSAY',
  'MISC',
];

export interface RevisionSummary {
  id: string;
  title: string;
  summary: string;
  created_at: string;
}

export interface Entry {
  id: string;
  slug: string;
  title: string;
  bucket: EntryBucket;
  tag: EntryTag;
  summary: string;
  body_md: string;
  cover_url?: string | null;
  specs?: Record<string, string>;
  revisions?: RevisionSummary[];
  overhang_feature: 0 | 1;
  draft: 0 | 1;
  created_at: string;
  updated_at: string;
}

export interface UpdateItem {
  id: string;
  slug: string;
  title: string;
  bucket: EntryBucket;
  tag: EntryTag;
  date: string;
}

export interface AlbumItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  created_at: string;
  media_count: number;
  cover_url: string | null;
}

export interface OpticItem {
  id: string;
  filename?: string;
  url: string;
  slot: 'portrait' | 'right-wing' | 'seam-thumb' | 'article-figure' | 'optics-gallery';
  width: number;
  height: number;
  size_bytes?: number;
  caption: string;
  hover_text?: string;
  location: string;
  album_id?: string | null;
  album_slug?: string | null;
  album_title?: string | null;
  entry_id?: string | null;
  entry_slug?: string | null;
  entry_title?: string | null;
  created_at: string;
}

export const SEED_ENTRIES: readonly Entry[] = [
  {
    id: 'ent-014',
    slug: 'append-only-wal-cms',
    title: 'Append-Only WAL Ingestion & Single-Binary CMS',
    bucket: 'projects',
    tag: 'SYSTEMS',
    summary: 'Single-binary HTTP publishing engine backed by SQLite WAL with sub-2ms local reads.',
    specs: {
      RUNTIME: 'Rust / Axum',
      STORAGE: 'SQLite WAL + WebP',
      LATENCY: 'p99 < 2.0ms',
      STATUS: 'PRODUCTION',
    },
    overhang_feature: 0,
    draft: 0,
    created_at: '2026-12-12',
    updated_at: '2026-12-12',
    body_md: `Most personal archives over-allocate infrastructure long before traffic ever arrives. Running a single compiled HTTP binary directly over SQLite in WAL mode eliminates connection-pool hops, keeps read p99 under 2ms on a single node, and preserves full ACID durability with zero external broker overhead.

## Deterministic Durability on One Node

Write paths serialize cleanly behind a bounded worker channel while concurrent readers snapshot committed frames lock-free. Static media uploads are validated by magic bytes, stripped of EXIF metadata, and served as immutable WebP payloads with strong ETags.

\`\`\`sql
-- sqlite3 startup pragmas (single-node deterministic durability)
PRAGMA journal_mode = WAL;
PRAGMA synchronous  = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA cache_size   = -32000;
\`\`\`

## Operational Constraints

- Keep binary memory footprint below 28 MiB under steady read load.
- Never bake visual dithering onto disk; store clean neutral WebP and render optics client-side.
- Expose a lock-free \`/api/health\` probe responding under 5ms for telemetry heartbeat checks.

> Simplicity is a latency feature. Every network hop you refuse to build is an outage class you never wake up for.`,
  },
  {
    id: 'ent-013',
    slug: 'bounded-backpressure-queues',
    title: 'Bounded Backpressure Queues Without Goroutine Leaks',
    bucket: 'writing',
    tag: 'TECH',
    summary: 'Designing explicit drop/block admission boundaries for high-burst webhook workers.',
    overhang_feature: 0,
    draft: 0,
    created_at: '2026-11-28',
    updated_at: '2026-11-28',
    body_md: `Unbounded worker pools look fast in staging and collapse quietly at 3 AM when downstream PostgreSQL stalls for 90 seconds. The real failure mode is rarely CPU exhaustion; it is memory pressure from queued closures waiting on a dead socket.

## Admission Control at the Edge

Every ingress handler must negotiate a fixed-size ring buffer before acknowledging work. When saturation hits 100%, return \`429 Too Many Requests\` with an explicit \`Retry-After\` budget rather than accepting promises the process cannot flush.

\`\`\`go
select {
case workCh <- job:
    return http.StatusAccepted
case <-ctx.Done():
    return http.StatusRequestTimeout
default:
    metrics.DroppedJobs.Inc()
    return http.StatusTooManyRequests
}
\`\`\`

## Graceful Drain Sequence

- Stop HTTP listener intake first so no new tokens enter the ring.
- Close the intake channel and wait for worker goroutines with a strict 8-second deadline.
- Flush remaining idempotency watermarks to disk before process exit.`,
  },
  {
    id: 'ent-012',
    slug: 'zero-copy-range-proxy',
    title: 'Zero-Copy Range Streaming & Immutable Asset Proxy',
    bucket: 'projects',
    tag: 'TOOL',
    summary: 'Minimal reverse-proxy sidecar for byte-range WebP/audio delivery with strict header hygiene.',
    specs: {
      RUNTIME: 'Go 1.24',
      FOOTPRINT: '11 MiB RSS',
      CACHE: 'ETag + Immutable',
      STATUS: 'ACTIVE',
    },
    overhang_feature: 0,
    draft: 0,
    created_at: '2026-11-14',
    updated_at: '2026-11-14',
    body_md: `Serving small media assets and short audio loops from a single VPS does not require a multi-tier CDN control plane. A tiny static responder using \`sendfile\` / \`io.CopyN\` with content-addressed UUID filenames achieves near wire-speed delivery and eliminates cache invalidation bugs entirely.

## Immutable Naming Contract

Every uploaded image receives a fresh UUID filename upon WebP transcode. Because bytes at a given URL never mutate in place, downstream browsers cache assets for one year safely:

\`\`\`http
Cache-Control: public, max-age=31536000, immutable
X-Content-Type-Options: nosniff
Content-Type: image/webp
\`\`\`

- Rejects path traversal and non-canonical query strings before touching disk.
- Caps single-upload raw payloads at 5 MiB prior to image decoding.`,
  },
  {
    id: 'ent-011',
    slug: 'idempotency-keys-postgres',
    title: 'Idempotency Keys & Replay-Safe Webhook Consumers',
    bucket: 'writing',
    tag: 'TECH',
    summary: 'Avoiding duplicate side effects during payment retries using a single unique ledger table.',
    overhang_feature: 0,
    draft: 0,
    created_at: '2026-10-29',
    updated_at: '2026-10-29',
    body_md: `At-least-once delivery is the default across payment gateways and message queues. Treating duplicate webhook deliveries as exceptional edge cases guarantees subtle double-charge incidents.

## Ledger-First Commit Pattern

Insert the provider event ID into an indexed \`processed_events\` table inside the exact same SQL transaction as the domain balance mutation. If \`ON CONFLICT DO NOTHING\` returns zero rows, short-circuit and return \`200 OK\`.

\`\`\`sql
INSERT INTO processed_events (event_id, payload_hash, received_at)
VALUES ($1, $2, NOW())
ON CONFLICT (event_id) DO NOTHING
RETURNING event_id;
\`\`\`

Store a SHA-256 hash of the canonical request body alongside the key so conflicting replays with mutated payloads trigger an immediate audit alert instead of silently succeeding.`,
  },
  {
    id: 'ent-010',
    slug: 'why-2002-interfaces-felt-physical',
    title: 'Why 2002 Interfaces Felt Like Machined Instruments',
    bucket: 'writing',
    tag: 'ESSAY',
    summary: 'Notes on 1px bevel buffers, density, and why flat SaaS cards erased spatial memory.',
    overhang_feature: 0,
    draft: 0,
    created_at: '2026-10-16',
    updated_at: '2026-10-16',
    body_md: `Before everything converged on 16px rounded white cards over pale gray backgrounds, web interfaces borrowed their grammar from audio racks, avionics bezels, and Win32 tool palettes.

## The 1px Transition Buffer

When two flat dark rectangles collide directly, the eye reads a flat sticker. Insert a 1px dark recessed groove paired with a 1px steel catch-light between them, and suddenly the eye perceives machined aluminum plates bolted onto a chassis.

- Asymmetric frames create unmistakable landmarks so you always know where you are on screen.
- Fixed bitmap typography snaps cleanly to integer grids instead of floating in blurred vector haze.
- Restraint still matters: give the reading well dark quiet texture and let the chrome frame it.`,
  },
  {
    id: 'ent-009',
    slug: 'midnight-krl-field-notes',
    title: 'Midnight KRL & 2004 Digicam Flash Experiments',
    bucket: 'writing',
    tag: 'MISC',
    summary: 'Unserious late-night transit snapshots, cheap CCD sensors, and sodium-vapor skies.',
    overhang_feature: 1,
    draft: 0,
    created_at: '2026-10-03',
    updated_at: '2026-10-03',
    body_md: `Not everything on a backend engineer's site needs to be a distributed systems postmortem. Half the fun of keeping a personal corner of the web is having a shelf for late-night walks, cheap 2000s point-and-shoot cameras, and weird little experiments.

## Direct Flash Rules

- Shoot on an old CCD pocket camera at ISO 400 and embrace the luminance grain.
- Twilight skies right after rain turn concrete overpasses into natural steel-blue color grades.
- Pass the output through a 4x4 Bayer matrix and watch random street scenes look like PS2 loading screens.

> Casual dispatches live here under [MISC] instead of hiding behind a corporate-sounding Lab tab.`,
  },
  {
    id: 'ent-008',
    slug: 'coffee-ratio-cli-toy',
    title: 'Tiny Pour-Over Ratio Calculator in 38 Lines of POSIX sh',
    bucket: 'writing',
    tag: 'MISC',
    summary: 'A completely unnecessary terminal script for dialing in 1:16 V60 brews before standup.',
    overhang_feature: 1,
    draft: 0,
    created_at: '2026-09-19',
    updated_at: '2026-09-19',
    body_md: `Built this on a rainy Sunday because opening a browser tab just to multiply 15 grams by 16 felt spiritually wrong.

\`\`\`sh
#!/bin/sh
dose="\${1:-15}"
ratio="\${2:-16}"
water=$((dose * ratio))
bloom=$((dose * 2))
printf "DOSE: %dg | BLOOM: %dml (0:35) | TOTAL: %dml\n" "$dose" "$bloom" "$water"
\`\`\`

Zero dependencies, starts in 1.2 milliseconds, and never asks you to accept cookies.`,
  },
];

export const SEED_OPTICS: readonly OpticItem[] = [
  {
    id: 'por-00',
    url: '/seed-media/portrait-ravif.webp',
    slot: 'portrait',
    width: 687,
    height: 900,
    caption: 'RAVIF ▪ COASTAL DUSK',
    location: 'SOUTH COAST 17:48 WIB',
    created_at: '2026-12-26',
  },
  {
    id: 'opt-01',
    url: '/seed-media/wing-01.webp',
    slot: 'right-wing',
    width: 420,
    height: 920,
    caption: 'DUSK WINDOW ▪ JKT',
    location: 'JAKARTA 18:14 WIB',
    created_at: '2026-12-08',
  },
  {
    id: 'opt-02',
    url: '/seed-media/seam-01.webp',
    slot: 'seam-thumb',
    width: 216,
    height: 124,
    caption: 'DUSK SHORELINE',
    location: 'SOUTH COAST 17:52 WIB',
    created_at: '2026-11-22',
  },
  {
    id: 'opt-03',
    url: '/seed-media/seam-02.webp',
    slot: 'seam-thumb',
    width: 216,
    height: 124,
    caption: 'HORIZON LINE',
    location: 'COASTAL SILHOUETTE 18:05 WIB',
    created_at: '2026-11-22',
  },
  {
    id: 'opt-04',
    url: '/seed-media/seam-03.webp',
    slot: 'seam-thumb',
    width: 216,
    height: 124,
    caption: 'FLASH STUDY 03',
    location: 'DIRECT FLASH MONO 23:18 WIB',
    created_at: '2026-10-11',
  },
];

export const GUESTBOOK_MOODS = [
  'SIGNAL',
  'STATIC',
  'FOG',
  'GHOST',
  'ECHO',
  'LOFI',
] as const;

export interface GuestbookItem {
  id: string;
  name: string;
  message: string;
  mood: string;
  site_url: string | null;
  created_at: string;
}

export const SEED_GUESTBOOK: readonly GuestbookItem[] = [
  {
    id: 'gb-seed-01',
    name: 'NIGHT_SHIFT',
    message: 'love the dark CRT grain & PS2 menu energy. bookmarked this corner.',
    mood: 'STATIC',
    site_url: null,
    created_at: '2026-12-20T16:40:00Z',
  },
  {
    id: 'gb-seed-02',
    name: 'fog_listener',
    message: 'the midnight 8bit loop inside [DECK] hits hard at 2AM.',
    mood: 'LOFI',
    site_url: null,
    created_at: '2026-12-14T19:12:00Z',
  },
  {
    id: 'gb-seed-03',
    name: 'krl_commuter',
    message: 'rust + sqlite wal + zero framework bloat. respect.',
    mood: 'SIGNAL',
    site_url: null,
    created_at: '2026-12-08T11:05:00Z',
  },
];
