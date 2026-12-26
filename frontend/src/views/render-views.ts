import {
  GUESTBOOK_MOODS,
  type AlbumItem,
  type Entry,
  type EntryTag,
  type GuestbookItem,
  type OpticItem,
} from '../api/client';
import { openOpticLightbox, type LightboxSlide } from '../engine/lightbox';
import {
  hydrateMarkdownRetroImages,
  renderSafeMarkdown,
} from '../engine/markdown';
import { createRetroImage, type OpticsFilter } from '../engine/retro-image';

export type NavTabId =
  | 'INDEX'
  | 'PROJECTS'
  | 'WRITING'
  | 'OPTICS'
  | 'ABOUT'
  | 'GUESTBOOK';
export type HomeMenuMode = 'root' | 'work' | 'personal';
export type WritingFilter = string;
export type OpticsFilterKind = 'ALL' | 'POSTS' | 'ALBUMS';

export interface OpticsAlbumGroup {
  key: string;
  kind: 'post' | 'album' | 'roll';
  slug: string;
  title: string;
  subtitle: string;
  date: string;
  entrySlug?: string;
  coverUrl: string;
  items: OpticItem[];
}

export type PortalMenuAction =
  | { type: 'mode'; mode: HomeMenuMode }
  | { type: 'tab'; tab: Exclude<NavTabId, 'INDEX'>; writingFilter?: string }
  | { type: 'arcade' };

export interface PortalMenuEntry {
  num: string;
  title: string;
  desc: string;
  meta: string;
  targetLabel: string;
  isBack?: boolean;
  action: PortalMenuAction;
}

export interface PortalCounts {
  projects: number;
  writing: number;
  techWriting: number;
  optics: number;
  guestbook: number;
}

export function getPortalMenuItems(
  mode: HomeMenuMode,
  counts: PortalCounts,
): PortalMenuEntry[] {
  const p = String(counts.projects).padStart(2, '0');
  const w = String(counts.writing).padStart(2, '0');
  const tw = String(counts.techWriting).padStart(2, '0');
  const o = String(counts.optics).padStart(2, '0');
  const g = String(counts.guestbook).padStart(2, '0');

  if (mode === 'work') {
    return [
      {
        num: '01',
        title: 'PROJECTS',
        desc: 'Backend systems, Linux, networking & self-hosted infra.',
        meta: `${p} SYSTEMS`,
        targetLabel: 'TARGET // PROJECTS',
        action: { type: 'tab', tab: 'PROJECTS' },
      },
      {
        num: '02',
        title: 'TECH NOTES',
        desc: 'Architecture write-ups, WAL internals & systems logs.',
        meta: `${tw} TECH`,
        targetLabel: 'TARGET // TECH',
        action: { type: 'tab', tab: 'WRITING', writingFilter: 'TECH' },
      },
      {
        num: '03',
        title: 'ABOUT / RPG',
        desc: 'Character Status Screen, stack loadout & key items.',
        meta: 'LV.24 ▪ STATUS',
        targetLabel: 'SUBJECT // RAVIF',
        action: { type: 'tab', tab: 'ABOUT' },
      },
      {
        num: '«',
        title: 'BACK TO TITLE',
        desc: 'Kembali ke layar utama (WORK / PERSONAL / ARCADE).',
        meta: 'ESC',
        targetLabel: '',
        isBack: true,
        action: { type: 'mode', mode: 'root' },
      },
    ];
  }

  if (mode === 'personal') {
    return [
      {
        num: '01',
        title: 'WRITING & [MISC]',
        desc: 'Essays, poems, zines & casual [MISC] dispatches.',
        meta: `${w} ENTRIES`,
        targetLabel: 'TARGET // WRITING',
        action: { type: 'tab', tab: 'WRITING', writingFilter: 'ALL' },
      },
      {
        num: '02',
        title: 'OPTICS GALLERY',
        desc: 'Photo darkroom & Bayer 4×4 contact sheets.',
        meta: `${o} FRAMES`,
        targetLabel: 'TARGET // OPTICS',
        action: { type: 'tab', tab: 'OPTICS' },
      },
      {
        num: '03',
        title: 'GUESTBOOK',
        desc: 'Tinggalkan pesan / transmisi singkat di arsip situs.',
        meta: `${g} SIGNALS`,
        targetLabel: 'TARGET // GUESTBOOK',
        action: { type: 'tab', tab: 'GUESTBOOK' },
      },
      {
        num: '«',
        title: 'BACK TO TITLE',
        desc: 'Kembali ke layar utama (WORK / PERSONAL / ARCADE).',
        meta: 'ESC',
        targetLabel: '',
        isBack: true,
        action: { type: 'mode', mode: 'root' },
      },
    ];
  }

  return [
    {
      num: '01',
      title: 'WORK',
      desc: 'Backend systems, Linux engineering & RPG character profile.',
      meta: `${p} SYS ▪ PROFILE`,
      targetLabel: 'SECTOR // WORK',
      action: { type: 'mode', mode: 'work' },
    },
    {
      num: '02',
      title: 'PERSONAL',
      desc: 'Essays, [MISC], photo darkroom & archival guestbook.',
      meta: `${w} LOGS ▪ ${o} OPTICS`,
      targetLabel: 'SECTOR // PERSONAL',
      action: { type: 'mode', mode: 'personal' },
    },
    {
      num: '03',
      title: 'ARCADE',
      desc: 'Insert cartridge: STATIC_SNAKE.EXE & PONG.EXE.',
      meta: 'SNAKE ▪ PONG',
      targetLabel: 'CARTRIDGE // ARCADE',
      action: { type: 'arcade' },
    },
  ];
}

export interface ViewRenderContext {
  activeTab: NavTabId;
  homeMenuMode: HomeMenuMode;
  writingFilter: WritingFilter;
  activeArticle: Entry | null;
  entries: Entry[];
  optics: OpticItem[];
  albums: AlbumItem[];
  guestbook: GuestbookItem[];
  opticsFilter: OpticsFilter;
  opticsAlbumKey: string | null;
  opticsFilterKind: OpticsFilterKind;
  portraitIndex: number;
  selectedMenuIndex: number;
  onSelectPortraitIndex: (nextIndex: number) => void;
  onCycleOpticsFilter: () => void;
  onSelectMenuIndex: (index: number) => void;
  onSetHomeMenuMode: (mode: HomeMenuMode) => void;
  onOpenArcade: () => void;
  onPlayClickSfx: () => void;
  onCopyEmail: () => void;
  onCopyLink: (path: string) => void;
  onOpenArticle: (slug: string) => void;
  onCloseArticle: () => void;
  onSelectWritingFilter: (filter: WritingFilter) => void;
  onNavigateTab: (tab: NavTabId, writingFilter?: string) => void;
  onOpenOpticsAlbum: (albumKey: string) => void;
  onCloseOpticsAlbum: () => void;
  onSelectOpticsFilter: (kind: OpticsFilterKind) => void;
  onSubmitGuestbook: (input: {
    name: string;
    message: string;
    mood: string;
    site_url?: string;
    trap?: string;
  }) => Promise<void>;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, '.');
}

function tagBadgeClass(tag: EntryTag): string {
  return tag === 'MISC' ? 'tag-badge tag-badge--misc' : 'tag-badge';
}

const DEFAULT_CURATED_PORTRAIT: OpticItem = {
  id: 'por-default-ravif',
  url: '/seed-media/portrait-ravif.webp',
  slot: 'portrait',
  width: 687,
  height: 900,
  caption: 'RAVIF ▪ COASTAL DUSK',
  location: 'SOUTH COAST 17:48 WIB',
  created_at: '2026-12-26',
};

function resolvePortraitFrames(optics: OpticItem[]): OpticItem[] {
  // Strictly curated: ONLY photos explicitly tagged as slot === 'portrait' (max 3)
  // Never pull random gallery/article/optics photos into Home.
  const portraits = optics
    .filter((item) => item.slot === 'portrait')
    .slice(0, 3);
  return portraits.length > 0 ? portraits : [DEFAULT_CURATED_PORTRAIT];
}

function renderBannerHtml(title: string, meta: string, lead: string): string {
  return `
    <header class="page-banner bevel-channel">
      <div class="page-banner__louvers louver-notches" aria-hidden="true"></div>
      <div class="page-banner__facet" aria-hidden="true"></div>
      <div class="page-banner__row">
        <h1 class="page-banner__title xp-crisp-display">${escapeText(title)}</h1>
        <span class="page-banner__meta hud-pixel">${escapeText(meta)}</span>
      </div>
      <p class="page-banner__lead">${escapeText(lead)}</p>
    </header>
    <div class="dotted-rail-h" aria-hidden="true"></div>
  `;
}

function renderIndexView(ctx: ViewRenderContext): HTMLElement {
  const section = document.createElement('main');
  section.className = 'home-portal';

  const frames = resolvePortraitFrames(ctx.optics);
  const safeIdx =
    frames.length > 0
      ? ((ctx.portraitIndex % frames.length) + frames.length) % frames.length
      : 0;
  const activeFrame = frames[safeIdx];

  const counts: PortalCounts = {
    projects: ctx.entries.filter((e) => e.bucket === 'projects').length,
    writing: ctx.entries.filter((e) => e.bucket === 'writing').length,
    techWriting: ctx.entries.filter(
      (e) => e.bucket === 'writing' && e.tag.toUpperCase() === 'TECH',
    ).length,
    optics: ctx.optics.filter((o) => o.slot !== 'portrait').length,
    guestbook: ctx.guestbook.length,
  };

  const menuItems = getPortalMenuItems(ctx.homeMenuMode, counts);
  const safeMenuIdx = Math.min(
    Math.max(0, ctx.selectedMenuIndex),
    Math.max(0, menuItems.length - 1),
  );
  const activeMenuItem = menuItems[safeMenuIdx] ?? menuItems[0];
  const canSwitch = frames.length > 1;
  const countText = `${String(safeIdx + 1).padStart(2, '0')} / ${String(
    Math.max(1, frames.length),
  ).padStart(2, '0')}`;
  const defaultBayLabel = `▪ OPTIC BAY ▪ ${countText}`;

  // Sculptural PS1/PS2 Nested Main Menu Column
  const menuCol = document.createElement('div');
  menuCol.className = 'portal-menu-col';

  const kickerRow = document.createElement('div');
  kickerRow.className = 'portal-kicker-row';
  kickerRow.innerHTML = `
    <span class="portal-kicker hud-pixel">▪ SUPERPOSER ▪ PERSONAL CONSOLE</span>
    <svg class="portal-arrow-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 5 L19 19 M19 9 L19 19 L9 19" fill="none" stroke="currentColor" stroke-width="1.6" />
    </svg>
  `;

  const topRule = document.createElement('div');
  topRule.className = 'dotted-rail-h';
  topRule.setAttribute('aria-hidden', 'true');

  const intro = document.createElement('div');
  intro.className = 'portal-intro';
  intro.innerHTML = `
    <h1 class="portal-title xp-crisp-display">RAVIF ▪ HOLLOW SPACE</h1>
    <p class="portal-bio">
      Rumah digital pribadi: proyek backend, tulisan santai &amp; esai, serta arsip foto
      berfilter Bayer 2002. Pilih sektor di bawah seperti main menu konsol.
    </p>
  `;

  const menuNav = document.createElement('nav');
  menuNav.className = 'ps2-menu';
  menuNav.setAttribute('aria-label', 'Main Portal Menu');

  if (ctx.homeMenuMode !== 'root') {
    const crumb = document.createElement('div');
    crumb.className = 'ps2-menu-crumb hud-pixel';
    crumb.innerHTML = `
      <span>MAIN MENU / ${ctx.homeMenuMode === 'work' ? '01 WORK' : '02 PERSONAL'}</span>
      <span>[ESC BACK]</span>
    `;
    menuNav.appendChild(crumb);
  }

  menuItems.forEach((item, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = item.isBack
      ? 'ps2-menu-item ps2-menu-item--back'
      : 'ps2-menu-item';
    btn.style.setProperty('--stagger', String(index));
    btn.dataset.menuIndex = String(index);
    btn.dataset.selected = String(index === safeMenuIdx);
    btn.innerHTML = `
      <span class="ps2-menu-item__cursor hud-pixel" aria-hidden="true">►</span>
      <span class="ps2-menu-item__num hud-pixel">${item.isBack ? '«' : `${item.num} /`}</span>
      <span class="ps2-menu-item__body">
        <span class="ps2-menu-item__title">${item.title}</span>
        <span class="ps2-menu-item__sub">${escapeText(item.desc)}</span>
      </span>
      <span class="ps2-menu-item__meta hud-pixel">${escapeText(item.meta)}</span>
    `;
    btn.addEventListener('mouseenter', () => {
      ctx.onSelectMenuIndex(index);
    });
    btn.addEventListener('focus', () => {
      ctx.onSelectMenuIndex(index);
    });
    btn.addEventListener('click', () => {
      if (item.action.type === 'mode') {
        ctx.onSetHomeMenuMode(item.action.mode);
      } else if (item.action.type === 'arcade') {
        ctx.onOpenArcade();
      } else {
        ctx.onNavigateTab(item.action.tab, item.action.writingFilter);
      }
    });
    menuNav.appendChild(btn);
  });

  menuNav.addEventListener('mouseleave', () => {
    const bayLabelEl = document.getElementById('portrait-bay-label');
    if (bayLabelEl) {
      bayLabelEl.textContent = defaultBayLabel;
    }
  });

  const readout = document.createElement('div');
  readout.className = 'ps2-readout bevel-recessed';
  readout.innerHTML = `
    <span class="ps2-readout__tag hud-pixel" id="ps2-readout-tag">
      ► SELECT [${activeMenuItem.num} ${activeMenuItem.title}]
    </span>
    <p class="ps2-readout__desc">
      <span id="ps2-readout-desc">${escapeText(activeMenuItem.desc)}</span><span class="ps2-readout__cursor" aria-hidden="true">_</span>
    </p>
  `;

  const hint = document.createElement('div');
  hint.className = 'portal-hint hud-pixel';
  hint.textContent =
    ctx.homeMenuMode === 'root'
      ? '↑↓ SELECT  ▪  ENTER OPEN  ▪  [?] GUIDE'
      : '↑↓ SELECT  ▪  ENTER OPEN  ▪  ESC BACK';

  menuCol.append(kickerRow, topRule, intro, menuNav, readout, hint);

  // Center Vertical Dotted Drafting Divider (desktop only)
  const divider = document.createElement('div');
  divider.className = 'portal-divider';
  divider.setAttribute('aria-hidden', 'true');
  divider.innerHTML = `
    <span class="portal-divider__tick">+</span>
    <span class="portal-divider__tick">+</span>
  `;

  // Chamfered Machined Portrait Viewfinder Bay
  const portraitCol = document.createElement('div');
  portraitCol.className = 'portal-portrait-col';

  const cut = document.createElement('div');
  cut.className = 'portrait-cut';

  const frame = document.createElement('div');
  frame.className = 'portrait-frame';

  const bayHead = document.createElement('div');
  bayHead.className = 'portrait-bay-head steel-plate hud-pixel';
  bayHead.innerHTML = `
    <span id="portrait-bay-label" data-default="${escapeText(defaultBayLabel)}">${escapeText(defaultBayLabel)}</span>
    <span class="grip-pips" aria-hidden="true"></span>
  `;

  const viewport = document.createElement('div');
  viewport.className = 'portal-portrait-viewport bevel-recessed';
  if (activeFrame) {
    viewport.appendChild(
      createRetroImage({
        src: activeFrame.url,
        alt: activeFrame.caption,
        width: 420,
        height: 525,
        pixelStep: 0.6,
        coords: activeFrame.location || 'PORTRAIT ▪ BAYER 4X4',
        caption: activeFrame.caption,
        lightbox: true,
        filter: ctx.opticsFilter,
      }),
    );
  }
  const shutterOverlay = document.createElement('div');
  shutterOverlay.className = 'portrait-shutter-overlay';
  shutterOverlay.setAttribute('aria-hidden', 'true');
  viewport.appendChild(shutterOverlay);

  const controls = document.createElement('div');
  controls.className = 'portrait-controls';
  controls.innerHTML = `
    <button
      type="button"
      class="portrait-nav-btn bevel-raised hud-pixel"
      id="btn-portrait-prev"
      aria-label="Previous portrait photo"
      ${canSwitch ? '' : 'disabled'}
    >
      ◄
    </button>
    <div class="portrait-meta bevel-recessed">
      <span class="portrait-meta__caption">${escapeText(
        activeFrame?.caption || 'SUPERPOSER',
      )}</span>
    </div>
    <button
      type="button"
      class="portrait-nav-btn bevel-raised hud-pixel"
      id="btn-portrait-next"
      aria-label="Next portrait photo"
      ${canSwitch ? '' : 'disabled'}
    >
      ►
    </button>
  `;

  frame.append(bayHead, viewport, controls);
  cut.appendChild(frame);

  const lensRow = document.createElement('div');
  lensRow.className = 'portrait-lens-row bevel-recessed';
  lensRow.innerHTML = `
    <span class="portrait-lens-row__label hud-pixel">
      LENS: ${ctx.opticsFilter.toUpperCase()}
    </span>
    <button
      type="button"
      class="portrait-lens-btn bevel-raised hud-pixel"
      id="btn-home-cycle-optics"
    >
      [CYCLE »]
    </button>
  `;

  portraitCol.append(cut, lensRow);

  if (canSwitch) {
    controls
      .querySelector('#btn-portrait-prev')
      ?.addEventListener('click', () => {
        ctx.onSelectPortraitIndex((safeIdx - 1 + frames.length) % frames.length);
      });
    controls
      .querySelector('#btn-portrait-next')
      ?.addEventListener('click', () => {
        ctx.onSelectPortraitIndex((safeIdx + 1) % frames.length);
      });
  }

  lensRow
    .querySelector('#btn-home-cycle-optics')
    ?.addEventListener('click', () => {
      ctx.onCycleOpticsFilter();
    });

  section.append(menuCol, divider, portraitCol);
  return section;
}

function renderArticleReader(ctx: ViewRenderContext, entry: Entry): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'reader-shell bevel-channel scanline-weave wipe-in';

  const returnLabel = entry.bucket === 'projects' ? 'PROJECTS' : 'WRITING';

  pane.innerHTML = `
    <div class="reader-topbar">
      <button type="button" class="action-btn hud-pixel" id="btn-back-archive">
        <span class="action-btn__accent">«</span>
        <span>RETURN TO ${returnLabel}</span>
      </button>
      <span class="hud-pixel" style="font-size: 12px; color: var(--read-muted);">
        ${escapeText(formatDate(entry.created_at))}
      </span>
    </div>

    <div class="entry-header-bar steel-plate bevel-channel">
      <span class="entry-header-bar__title">${escapeText(entry.title)}</span>
      <span class="entry-header-bar__meta hud-pixel">[${escapeText(entry.tag)}]</span>
    </div>

    <div class="entry-kicker">
      <span class="tag-badge hud-pixel">${escapeText(entry.bucket.toUpperCase())}</span>
      <span>${escapeText(entry.summary)}</span>
    </div>

    ${
      entry.specs
        ? `<div class="spec-strip bevel-recessed">
            ${Object.entries(entry.specs)
              .map(
                ([k, v]) => `
                  <div class="spec-strip__pair">
                    <span class="spec-strip__k">${escapeText(k)}</span>
                    <span class="spec-strip__v">${escapeText(v)}</span>
                  </div>
                `,
              )
              .join('')}
          </div>`
        : ''
    }

    <article class="reader-article">
      ${renderSafeMarkdown(entry.body_md)}
    </article>
  `;

  const articleEl = pane.querySelector<HTMLElement>('.reader-article');
  if (articleEl) {
    hydrateMarkdownRetroImages(articleEl, ctx.opticsFilter);
  }

  pane.querySelector('#btn-back-archive')?.addEventListener('click', () => {
    ctx.onCloseArticle();
  });

  return pane;
}

const DC_NODE_SLOTS: readonly { x: number; y: number; side: 'left' | 'right' }[] = [
  { x: 24, y: 34, side: 'left' },
  { x: 76, y: 32, side: 'right' },
  { x: 20, y: 68, side: 'left' },
  { x: 80, y: 66, side: 'right' },
  { x: 35, y: 50, side: 'left' },
  { x: 65, y: 50, side: 'right' },
  { x: 28, y: 20, side: 'left' },
  { x: 72, y: 20, side: 'right' },
];

function shortProjectLabel(title: string): string {
  const clean = title.replace(/[^a-zA-Z0-9\s-]/g, '').trim();
  const words = clean.split(/\s+/).slice(0, 2).join(' ').toUpperCase();
  return words.length > 14 ? `${words.slice(0, 12)}..` : words || 'NODE';
}

function buildDataCenterSvg(
  nodeCoords: ReadonlyArray<{ x: number; y: number; active: boolean; idx: number }>,
): string {
  const vx = 480;
  const vy = 200;
  let lines = '';

  // Perspective floor & ceiling rays
  for (let i = -6; i <= 6; i++) {
    const bx = vx + i * 110;
    lines += `<line x1="${vx}" y1="${vy}" x2="${bx}" y2="440" stroke="rgba(86,108,132,0.16)" stroke-width="1"/>`;
    lines += `<line x1="${vx}" y1="${vy}" x2="${bx}" y2="0" stroke="rgba(86,108,132,0.12)" stroke-width="1"/>`;
  }

  // Overhead cable trays
  [0.24, 0.45, 0.68, 0.9].forEach((depth) => {
    const yt = Math.round(vy - 185 * depth);
    const hw = Math.round(470 * depth);
    lines += `<line x1="${vx - hw}" y1="${yt}" x2="${vx + hw}" y2="${yt}" stroke="rgba(94,114,138,0.22)" stroke-width="1.2"/>`;
  });

  // Receding server rack monoliths + deterministic LED matrices
  let racks = '';
  const slices: readonly (readonly [number, number])[] = [
    [0.18, 0.3],
    [0.33, 0.48],
    [0.52, 0.72],
    [0.76, 0.99],
  ];
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const side of [-1, 1] as const) {
    slices.forEach(([t0, t1]) => {
      const a = Math.round(vx + side * (74 + 400 * t0));
      const b = Math.round(vx + side * (74 + 400 * t1));
      const x0 = Math.min(a, b);
      const x1 = Math.max(a, b);
      const yt0 = Math.round(vy - 168 * t0);
      const yb0 = Math.round(vy + 205 * t0);
      const yt1 = Math.round(vy - 168 * t1);
      const yb1 = Math.round(vy + 205 * t1);
      const pts =
        side === 1
          ? `${x0},${yt0} ${x1},${yt1} ${x1},${yb1} ${x0},${yb0}`
          : `${x0},${yt1} ${x1},${yt0} ${x1},${yb0} ${x0},${yb1}`;
      const shade = Math.round(10 + t0 * 11);
      racks += `<polygon points="${pts}" fill="rgb(${shade},${shade + 2},${shade + 6})" stroke="rgba(68,84,104,0.46)" stroke-width="1"/>`;

      const rows = 9;
      for (let r = 1; r < rows; r++) {
        const fr = r / rows;
        const ly0 = Math.round(yt0 + (yb0 - yt0) * fr);
        const ly1 = Math.round(yt1 + (yb1 - yt1) * fr);
        if (side === 1) {
          racks += `<line x1="${x0 + 2}" y1="${ly0}" x2="${x1 - 2}" y2="${ly1}" stroke="rgba(48,60,76,0.34)" stroke-width="1"/>`;
        } else {
          racks += `<line x1="${x0 + 2}" y1="${ly1}" x2="${x1 - 2}" y2="${ly0}" stroke="rgba(48,60,76,0.34)" stroke-width="1"/>`;
        }

        const cols = t0 < 0.5 ? 3 : 4;
        for (let c = 0; c < cols; c++) {
          if (rand() < 0.45) continue;
          const fc = (c + 0.5) / cols;
          const lx = Math.round(x0 + (x1 - x0) * fc);
          const ly = Math.round((ly0 + ly1) * 0.5) - 3;
          const pick = rand();
          const color =
            pick < 0.48
              ? 'var(--scope-trace)'
              : pick < 0.8
                ? 'var(--signal-accent)'
                : '#e8b878';
          const sz = t0 < 0.5 ? 2 : 3;
          const blink = rand() > 0.78;
          const delay = ((c * 0.4 + r * 0.25) % 2.4).toFixed(2);
          racks += `<rect x="${lx}" y="${ly}" width="${sz}" height="${sz}" fill="${color}"${
            blink
              ? ` class="dc-led-blink" style="animation-delay:${delay}s"`
              : ' opacity="0.65"'
          }/>`;
        }
      }
    });
  }

  // Dynamic fibers from central vanishing core to each project node
  let fibers = '';
  nodeCoords.forEach((n) => {
    const nx = Math.round((n.x / 100) * 960);
    const ny = Math.round((n.y / 100) * 440);
    fibers += `<line class="dc-fiber" data-node-idx="${n.idx}" data-selected="${n.active}" x1="${vx}" y1="${vy}" x2="${nx}" y2="${ny}"/>`;
  });

  return `
    <svg class="dc-corridor-svg" viewBox="0 0 960 440" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="dc-core-glow" cx="50%" cy="46%" r="36%">
          <stop offset="0%" stop-color="var(--signal-accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#050608" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="960" height="440" fill="#06070a"/>
      <rect width="960" height="440" fill="url(#dc-core-glow)"/>
      ${lines}
      ${racks}
      ${fibers}
      <circle cx="${vx}" cy="${vy}" r="14" fill="none" stroke="var(--signal-accent)" stroke-opacity="0.45" stroke-dasharray="3 3"/>
      <circle cx="${vx}" cy="${vy}" r="3" fill="var(--signal-accent)"/>
    </svg>
  `;
}

function renderProjectsView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane wipe-in';

  const projects = ctx.entries.filter((e) => e.bucket === 'projects');

  pane.innerHTML = `
    ${renderBannerHtml(
      'PROJECTS // DATA CENTER',
      `${String(projects.length).padStart(2, '0')} NODES ONLINE`,
      'Hover node di koridor server untuk intip ringkasan & spec; klik node untuk masuk ke dossier penuh.',
    )}
    <div id="dc-root"></div>
  `;

  const root = pane.querySelector('#dc-root');
  if (!root) return pane;

  if (projects.length === 0) {
    root.innerHTML = `<p class="copy-block copy-muted">Belum ada node proyek yang aktif.</p>`;
    return pane;
  }

  let selectedIdx = 0;
  const isDesktop = () => window.matchMedia('(min-width: 840px)').matches;

  const nodeCoords = projects.map((_proj, idx) => {
    const slot = DC_NODE_SLOTS[idx % DC_NODE_SLOTS.length];
    const rowShift = Math.floor(idx / DC_NODE_SLOTS.length) * 6;
    return {
      idx,
      x: slot.x,
      y: Math.min(82, slot.y + rowShift),
      side: slot.side,
      active: idx === 0,
    };
  });

  const dcWrap = document.createElement('div');
  dcWrap.className = 'dc-console';

  const stageFrame = document.createElement('div');
  stageFrame.className = 'dc-stage-frame bevel-channel';
  stageFrame.innerHTML = `
    <div class="dc-stage-bar steel-plate hud-pixel">
      <span>CABINET // DC-01</span>
      <span class="dc-stage__temp">18C ▪ ${String(projects.length).padStart(2, '0')} NODES</span>
    </div>
    <div class="dc-stage" id="dc-stage">
      ${buildDataCenterSvg(nodeCoords)}
      <div class="dc-nodes-layer" id="dc-nodes-layer"></div>
      <aside class="dc-tooltip bevel-channel" id="dc-tooltip" data-anchor="right" aria-live="polite"></aside>
    </div>
  `;
  const stage = stageFrame.querySelector<HTMLElement>('#dc-stage')!;

  const mobileReadout = document.createElement('section');
  mobileReadout.className = 'dc-mobile-readout bevel-channel scanline-weave';
  mobileReadout.id = 'dc-mobile-readout';

  const dock = document.createElement('div');
  dock.className = 'dc-dock bevel-recessed';
  dock.setAttribute('aria-label', 'Quick access project nodes');

  const nodesLayer = stage.querySelector<HTMLElement>('#dc-nodes-layer')!;
  const tooltipEl = stage.querySelector<HTMLElement>('#dc-tooltip')!;

  const fillPreviewCard = (container: HTMLElement, idx: number, isDesktopTooltip: boolean): void => {
    const proj = projects[idx];
    const coord = nodeCoords[idx];
    if (!proj || !coord) return;
    const num = String(idx + 1).padStart(2, '0');
    const specEntries = proj.specs ? Object.entries(proj.specs).slice(0, 3) : [];

    if (isDesktopTooltip) {
      container.dataset.anchor = coord.x < 50 ? 'right' : 'left';
    }

    container.innerHTML = `
      <div class="dc-tooltip__head steel-plate hud-pixel">
        <span>NODE ${num} // PREVIEW</span>
        <span class="dc-tooltip__tag">[${escapeText(proj.tag)}]</span>
      </div>
      <div class="dc-tooltip__body scanline-weave">
        <div class="dc-tooltip__title hud-pixel">${escapeText(proj.title)}</div>
        ${
          proj.cover_url
            ? `<div class="dc-tooltip__cover bevel-recessed" id="dc-cover-slot-${isDesktopTooltip ? 'desk' : 'mob'}"></div>`
            : ''
        }
        <p class="dc-tooltip__desc">${escapeText(proj.summary)}</p>
        ${
          specEntries.length > 0
            ? `<div class="dc-spec-pills">
                ${specEntries
                  .map(
                    ([k, v]) =>
                      `<span class="dc-spec-pill hud-pixel">${escapeText(k)}: ${escapeText(v)}</span>`,
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div class="dc-tooltip__foot">
          <button type="button" class="action-btn hud-pixel js-dc-open">
            <span class="action-btn__accent">»</span>
            <span>[OPEN PROJECT]</span>
          </button>
          <span class="dc-tooltip__date hud-pixel">${escapeText(formatDate(proj.created_at))}</span>
        </div>
      </div>
    `;

    if (proj.cover_url) {
      const slotEl = container.querySelector<HTMLElement>(
        `#dc-cover-slot-${isDesktopTooltip ? 'desk' : 'mob'}`,
      );
      if (slotEl) {
        slotEl.appendChild(
          createRetroImage({
            src: proj.cover_url,
            alt: proj.title,
            width: 300,
            height: 112,
            pixelStep: 0.62,
            className: 'retro-img--thumb',
            label: `N${num}`,
            lightbox: false,
            filter: ctx.opticsFilter,
          }),
        );
      }
    }

    container.querySelector('.js-dc-open')?.addEventListener('click', () => {
      ctx.onOpenArticle(proj.slug);
    });
  };

  const selectNode = (idx: number, playSfx = false): void => {
    selectedIdx = idx;
    if (playSfx) ctx.onPlayClickSfx();

    stage.querySelectorAll<SVGLineElement>('.dc-fiber').forEach((line) => {
      line.dataset.selected = String(Number(line.dataset.nodeIdx) === idx);
    });
    nodesLayer.querySelectorAll<HTMLButtonElement>('.dc-node').forEach((btn) => {
      btn.dataset.selected = String(Number(btn.dataset.nodeIdx) === idx);
    });
    dock.querySelectorAll<HTMLButtonElement>('.dc-dock-btn').forEach((btn) => {
      btn.dataset.selected = String(Number(btn.dataset.nodeIdx) === idx);
    });

    fillPreviewCard(tooltipEl, idx, true);
    fillPreviewCard(mobileReadout, idx, false);
  };

  projects.forEach((proj, idx) => {
    const coord = nodeCoords[idx];
    const num = String(idx + 1).padStart(2, '0');
    const shortLbl = shortProjectLabel(proj.title);

    const nodeBtn = document.createElement('button');
    nodeBtn.type = 'button';
    nodeBtn.className = 'dc-node';
    nodeBtn.dataset.nodeIdx = String(idx);
    nodeBtn.dataset.selected = String(idx === 0);
    nodeBtn.style.left = `${coord.x}%`;
    nodeBtn.style.top = `${coord.y}%`;
    nodeBtn.setAttribute('aria-label', `Node ${num}: ${proj.title}`);
    nodeBtn.innerHTML = `
      <span class="dc-node__ring" aria-hidden="true">
        <span class="dc-node__num hud-pixel">${num}</span>
      </span>
      <span class="dc-node__label hud-pixel">[${num}] ${escapeText(shortLbl)}</span>
    `;

    nodeBtn.addEventListener('mouseenter', () => {
      if (selectedIdx !== idx) selectNode(idx, false);
    });
    nodeBtn.addEventListener('focus', () => {
      if (selectedIdx !== idx) selectNode(idx, false);
    });
    nodeBtn.addEventListener('click', () => {
      if (isDesktop()) {
        ctx.onOpenArticle(proj.slug);
      } else {
        selectNode(idx, true);
      }
    });
    nodesLayer.appendChild(nodeBtn);

    const dockBtn = document.createElement('button');
    dockBtn.type = 'button';
    dockBtn.className = 'dc-dock-btn hud-pixel';
    dockBtn.dataset.nodeIdx = String(idx);
    dockBtn.dataset.selected = String(idx === 0);
    dockBtn.innerHTML = `<span class="dc-dock-btn__num">[${num}]</span><span>${escapeText(shortLbl)}</span>`;
    dockBtn.addEventListener('mouseenter', () => {
      if (selectedIdx !== idx) selectNode(idx, false);
    });
    dockBtn.addEventListener('click', () => {
      if (isDesktop() || selectedIdx === idx) {
        ctx.onOpenArticle(proj.slug);
      } else {
        selectNode(idx, true);
      }
    });
    dock.appendChild(dockBtn);
  });

  selectNode(0, false);

  dcWrap.append(stageFrame, mobileReadout, dock);
  root.appendChild(dcWrap);
  return pane;
}

function extractNotePreview(bodyMd: string): {
  excerpt: string;
  quote: string | null;
  readMins: number;
} {
  const lines = bodyMd.split(/\r?\n/);
  const quoteLine = lines.find((ln) => ln.trim().startsWith('>'));
  const quote = quoteLine ? quoteLine.trim().replace(/^>\s*/, '') : null;

  const plain = bodyMd
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#+\s+/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const words = plain ? plain.split(/\s+/).length : 0;
  const readMins = Math.max(1, Math.round(words / 180));
  const excerpt =
    plain.length > 220 ? `${plain.slice(0, 217).trimEnd()}...` : plain;

  return { excerpt, quote, readMins };
}

function renderWritingView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane wipe-in';

  const allWriting = ctx.entries.filter((e) => e.bucket === 'writing');
  const filters: string[] = ['ALL', 'TECH', 'ESSAY', 'MISC'];
  allWriting.forEach((e) => {
    const t = e.tag.trim().toUpperCase();
    if (t && !filters.includes(t)) {
      filters.push(t);
    }
  });
  const writing = allWriting.filter((e) => {
    if (ctx.writingFilter === 'ALL') return true;
    return e.tag.toUpperCase() === ctx.writingFilter.toUpperCase();
  });

  pane.innerHTML = `
    ${renderBannerHtml(
      'WRITING // FOUND NOTES',
      `${String(writing.length).padStart(2, '0')} NOTES`,
      'Catatan teknis, esai, dan cerita santai [MISC]—pilih tag untuk menyaring lembar arsip.',
    )}

    <div class="filter-strip bevel-recessed" role="toolbar" aria-label="Filter tulisan berdasarkan tag">
      <span class="filter-strip__label hud-pixel">FILTER:</span>
      ${filters
        .map(
          (f) => `
            <button
              type="button"
              class="filter-btn hud-pixel"
              data-filter="${escapeText(f)}"
              aria-pressed="${f === ctx.writingFilter ? 'true' : 'false'}"
            >
              [${escapeText(f)}]
            </button>
          `,
        )
        .join('')}
    </div>

    <div id="writing-desk-root"></div>
  `;

  pane.querySelectorAll<HTMLButtonElement>('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.filter as WritingFilter | undefined;
      if (next) ctx.onSelectWritingFilter(next);
    });
  });

  const deskRoot = pane.querySelector('#writing-desk-root');
  if (!deskRoot) return pane;

  if (writing.length === 0) {
    deskRoot.innerHTML = `<p class="copy-block copy-muted">Belum ada tulisan untuk tag [${escapeText(ctx.writingFilter)}].</p>`;
    return pane;
  }

  let selectedIdx = 0;

  const desk = document.createElement('div');
  desk.className = 'notes-desk';

  const list = document.createElement('div');
  list.className = 'notes-list';

  const previewCol = document.createElement('aside');
  previewCol.className = 'notes-preview';
  previewCol.setAttribute('aria-live', 'polite');

  const renderPreview = (idx: number, animate: boolean): void => {
    const post = writing[idx];
    if (!post) return;
    const { excerpt, quote, readMins } = extractNotePreview(post.body_md);

    previewCol.innerHTML = `
      <div class="torn-sheet" data-tag="${escapeText(post.tag.toUpperCase())}">
        <span class="torn-note__tape torn-note__tape--l" aria-hidden="true"></span>
        <span class="torn-note__tape torn-note__tape--r" aria-hidden="true"></span>
        <span class="torn-note__pin" aria-hidden="true"></span>

        <div class="torn-sheet__meta hud-pixel">
          <span class="${tagBadgeClass(post.tag)}">[${escapeText(post.tag)}]</span>
          <span>DATED ${escapeText(formatDate(post.created_at))} ▪ ~${readMins} MIN</span>
        </div>

        <h2 class="torn-sheet__title hud-pixel">${escapeText(post.title)}</h2>

        <div class="torn-sheet__crease" aria-hidden="true"></div>

        <p class="torn-sheet__excerpt">${escapeText(excerpt || post.summary)}</p>

        ${
          quote
            ? `<blockquote class="torn-sheet__quote">“${escapeText(quote)}”</blockquote>`
            : ''
        }

        <div class="torn-sheet__actions">
          <button type="button" class="action-btn hud-pixel js-note-open">
            <span class="action-btn__accent">»</span>
            <span>[READ FULL NOTE]</span>
          </button>
          <button type="button" class="action-btn hud-pixel js-note-copy">
            <span>[COPY LINK]</span>
          </button>
        </div>
      </div>
    `;

    const sheet = previewCol.querySelector<HTMLElement>('.torn-sheet');
    if (animate && sheet) {
      sheet.classList.remove('is-glinting');
      void sheet.offsetWidth;
      sheet.classList.add('is-glinting');
    }

    previewCol.querySelector('.js-note-open')?.addEventListener('click', () => {
      ctx.onOpenArticle(post.slug);
    });
    previewCol.querySelector('.js-note-copy')?.addEventListener('click', () => {
      ctx.onCopyLink(`/entry/${encodeURIComponent(post.slug)}`);
    });
  };

  writing.forEach((post, idx) => {
    const { readMins } = extractNotePreview(post.body_md);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'torn-note dossier-cascade';
    btn.dataset.selected = String(idx === 0);
    btn.dataset.tag = post.tag.toUpperCase();
    btn.dataset.variant = String(idx % 3);
    btn.style.setProperty('--stagger', String(Math.min(idx, 5)));
    btn.innerHTML = `
      <span class="torn-note__tape" aria-hidden="true"></span>
      <span class="torn-note__pin" aria-hidden="true"></span>
      <span class="torn-note__meta hud-pixel">
        <span class="${tagBadgeClass(post.tag)}">[${escapeText(post.tag)}]</span>
        <span>${escapeText(formatDate(post.created_at))} ▪ ~${readMins} MIN</span>
      </span>
      <span class="torn-note__title hud-pixel">${escapeText(post.title)}</span>
      <span class="torn-note__summary">${escapeText(post.summary)}</span>
    `;

    const highlight = () => {
      if (selectedIdx === idx) return;
      selectedIdx = idx;
      list.querySelectorAll<HTMLButtonElement>('.torn-note').forEach((n, i) => {
        n.dataset.selected = String(i === idx);
      });
      renderPreview(idx, true);
    };

    btn.addEventListener('mouseenter', highlight);
    btn.addEventListener('focus', highlight);
    btn.addEventListener('click', () => {
      ctx.onOpenArticle(post.slug);
    });
    list.appendChild(btn);
  });

  renderPreview(0, false);
  desk.append(list, previewCol);
  deskRoot.appendChild(desk);
  return pane;
}

export function buildOpticsAlbums(
  optics: OpticItem[],
  albums: AlbumItem[],
  entries: Entry[],
): OpticsAlbumGroup[] {
  const groups: OpticsAlbumGroup[] = [];
  const assignedIds = new Set<string>();
  const isHeroOnlySlot = (item: OpticItem): boolean =>
    item.slot === 'right-wing' || item.slot === 'portrait';

  // 1. Custom standalone albums
  albums.forEach((album) => {
    const items = optics.filter((item) => item.album_id === album.id);
    if (items.length === 0) return;
    items.forEach((item) => assignedIds.add(item.id));
    groups.push({
      key: `album:${album.slug}`,
      kind: 'album',
      slug: album.slug,
      title: album.title,
      subtitle: album.description,
      date: items[0].created_at || album.created_at,
      coverUrl: album.cover_url ?? items[0].url,
      items,
    });
  });

  // 2. Post-linked albums
  entries
    .filter((entry) => entry.draft === 0)
    .forEach((entry) => {
      const items = optics.filter((item) => {
        if (assignedIds.has(item.id)) return false;
        if (item.entry_id && item.entry_id === entry.id) return true;
        if (!item.entry_id && !item.album_id && !isHeroOnlySlot(item)) {
          return (
            entry.body_md.includes(item.url) || entry.cover_url === item.url
          );
        }
        return false;
      });
      if (items.length === 0) return;
      items.forEach((item) => assignedIds.add(item.id));
      const cover =
        entry.cover_url && items.some((i) => i.url === entry.cover_url)
          ? entry.cover_url
          : items[0].url;
      groups.push({
        key: `post:${entry.slug}`,
        kind: 'post',
        slug: entry.slug,
        title: entry.title,
        subtitle: entry.summary,
        date: items[0].created_at || entry.created_at,
        entrySlug: entry.slug,
        coverUrl: cover,
        items,
      });
    });

  // 3. Remaining unfiled captures (excluding portrait/right-wing hero slots)
  const remaining = optics.filter(
    (item) => !assignedIds.has(item.id) && !isHeroOnlySlot(item),
  );
  const realUploads = remaining.filter(
    (item) => !item.url.startsWith('/seed-media/'),
  );
  const rollItems =
    realUploads.length > 0
      ? realUploads
      : groups.length === 0
        ? remaining
        : [];

  if (rollItems.length > 0) {
    groups.push({
      key: 'roll:unfiled',
      kind: 'roll',
      slug: 'unfiled',
      title: realUploads.length > 0 ? 'UNFILED ROLL' : 'ARCHIVAL SAMPLES',
      subtitle:
        realUploads.length > 0
          ? 'Standalone captures not yet assigned to a post or custom album.'
          : 'Default Bayer 4×4 contact frames active before live uploads.',
      date: rollItems[0].created_at,
      coverUrl: rollItems[0].url,
      items: rollItems,
    });
  }

  return groups.sort((a, b) => b.date.localeCompare(a.date));
}

function renderContactSheet(
  sheet: Element,
  items: OpticItem[],
  opticsFilter: OpticsFilter,
  rollLabel: string,
  onStepSfx: () => void,
): void {
  const slides: LightboxSlide[] = items.map((it) => ({
    src: it.url,
    alt: it.caption,
    caption: it.caption,
    coords: it.location,
  }));

  const bindPlateLightbox = (vp: HTMLElement, index: number, item: OpticItem): void => {
    vp.addEventListener('click', () => {
      openOpticLightbox({
        src: item.url,
        alt: item.caption,
        caption: item.caption,
        coords: item.location,
        slides,
        initialIndex: index,
        rollLabel,
        onStepSfx,
      });
    });
  };

  let idx = 0;
  while (idx < items.length) {
    if (idx + 1 < items.length) {
      const pair = document.createElement('div');
      pair.className = 'optics-pair';

      for (let offset = 0; offset < 2; offset++) {
        const slideIdx = idx + offset;
        const item = items[slideIdx];
        const num = String(slideIdx + 1).padStart(2, '0');
        const plate = document.createElement('figure');
        plate.className = 'optic-plate bevel-channel';
        plate.style.margin = '0';

        const vp = document.createElement('div');
        vp.className = 'optic-plate__viewport bevel-recessed';
        vp.appendChild(
          createRetroImage({
            src: item.url,
            alt: item.caption,
            width: offset === 0 ? 440 : 320,
            height: 220,
            pixelStep: 0.6,
            label: `${num}A`,
            coords: item.location,
            caption: item.caption,
            lightbox: false,
            filter: opticsFilter,
          }),
        );
        bindPlateLightbox(vp, slideIdx, item);

        const bar = document.createElement('figcaption');
        bar.className = 'optic-plate__bar steel-plate hud-pixel';
        bar.innerHTML = `
          <span>${escapeText(item.caption)}</span>
          <span class="optic-plate__loc">${escapeText(formatDate(item.created_at))}</span>
        `;

        plate.append(vp, bar);
        pair.appendChild(plate);
      }

      sheet.appendChild(pair);
      idx += 2;
    }

    if (idx < items.length) {
      const slideIdx = idx;
      const wideItem = items[slideIdx];
      const num = String(slideIdx + 1).padStart(2, '0');
      const widePlate = document.createElement('figure');
      widePlate.className = 'optic-plate bevel-channel';
      widePlate.style.margin = '0';

      const vp = document.createElement('div');
      vp.className =
        'optic-plate__viewport optic-plate__viewport--wide bevel-recessed';
      vp.appendChild(
        createRetroImage({
          src: wideItem.url,
          alt: wideItem.caption,
          width: 720,
          height: 210,
          pixelStep: 0.58,
          label: `${num}A`,
          coords: wideItem.location,
          caption: wideItem.caption,
          lightbox: false,
          filter: opticsFilter,
        }),
      );
      bindPlateLightbox(vp, slideIdx, wideItem);

      const bar = document.createElement('figcaption');
      bar.className = 'optic-plate__bar steel-plate hud-pixel';
      bar.innerHTML = `
        <span>${escapeText(wideItem.caption)}</span>
        <span class="optic-plate__loc">${escapeText(wideItem.location)}</span>
      `;

      widePlate.append(vp, bar);
      sheet.appendChild(widePlate);
      idx += 1;
    }
  }
}

function renderOpticsView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane wipe-in';

  const allAlbums = buildOpticsAlbums(ctx.optics, ctx.albums, ctx.entries);
  const selectedAlbum = ctx.opticsAlbumKey
    ? allAlbums.find((album) => album.key === ctx.opticsAlbumKey) ?? null
    : null;

  if (selectedAlbum) {
    const kindLabel =
      selectedAlbum.kind === 'post'
        ? '[POST]'
        : selectedAlbum.kind === 'album'
          ? '[ALBUM]'
          : '[ROLL]';

    pane.innerHTML = `
      <div class="reader-topbar">
        <button type="button" class="action-btn hud-pixel" id="btn-back-albums">
          <span class="action-btn__accent">&laquo;</span>
          <span>ALL ROLLS</span>
        </button>
        ${
          selectedAlbum.entrySlug
            ? `<button type="button" class="action-btn hud-pixel" id="btn-open-album-post">
                <span class="action-btn__accent">&raquo;</span>
                <span>READ POST</span>
              </button>`
            : `<span class="hud-pixel" style="font-size: 12px; color: var(--read-muted);">
                ${kindLabel} ${escapeText(formatDate(selectedAlbum.date))}
              </span>`
        }
      </div>

      ${renderBannerHtml(
        selectedAlbum.title.toUpperCase(),
        `${String(selectedAlbum.items.length).padStart(2, '0')} EXP ▪ 35MM ROLL`,
        selectedAlbum.subtitle || 'Contact sheet Bayer 4×4 — klik frame untuk proyektor 35mm.',
      )}

      <div class="optics-asymmetric" id="optics-sheet"></div>
    `;

    pane.querySelector('#btn-back-albums')?.addEventListener('click', () => {
      ctx.onCloseOpticsAlbum();
    });
    if (selectedAlbum.entrySlug) {
      const slug = selectedAlbum.entrySlug;
      pane
        .querySelector('#btn-open-album-post')
        ?.addEventListener('click', () => {
          ctx.onOpenArticle(slug);
        });
    }

    const sheet = pane.querySelector('#optics-sheet');
    if (sheet) {
      renderContactSheet(
        sheet,
        selectedAlbum.items,
        ctx.opticsFilter,
        selectedAlbum.title,
        ctx.onPlayClickSfx,
      );
    }
    return pane;
  }

  const visibleAlbums = allAlbums.filter((album) => {
    if (ctx.opticsFilterKind === 'POSTS') return album.kind === 'post';
    if (ctx.opticsFilterKind === 'ALBUMS') {
      return album.kind === 'album' || album.kind === 'roll';
    }
    return true;
  });

  const highlightItems = ctx.optics
    .filter((item) => item.slot === 'seam-thumb')
    .slice(0, 3);

  const highlightSlides: LightboxSlide[] = highlightItems.map((it) => ({
    src: it.url,
    alt: it.caption,
    caption: it.caption,
    coords: it.location,
  }));

  const filters: readonly { id: OpticsFilterKind; label: string }[] = [
    { id: 'ALL', label: 'ALL ROLLS' },
    { id: 'POSTS', label: 'FROM POSTS' },
    { id: 'ALBUMS', label: 'ALBUMS' },
  ];

  pane.innerHTML = `
    ${renderBannerHtml(
      'OPTICS // 35MM ROLLS',
      `${String(allAlbums.length).padStart(2, '0')} ROLLS ▪ ISO 400`,
      'Arsip foto filmstrip Bayer 4×4. Klik frame mana saja untuk membuka proyektor 35mm.',
    )}

    ${
      highlightItems.length > 0
        ? `<section class="optics-filmstrip" aria-label="35mm Highlight Filmstrip">
            <div class="proj-sprockets" aria-hidden="true"></div>
            <div class="proj-edge-code hud-pixel" aria-hidden="true">
              <span>SUPERPOSER 400</span>
              <span>HIGHLIGHT ROLL</span>
              <span>SAFETY FILM</span>
            </div>
            <div class="optics-highlights__strip" id="optics-highlights-strip"></div>
            <div class="proj-sprockets" aria-hidden="true"></div>
          </section>`
        : ''
    }

    <div class="filter-strip bevel-recessed" role="toolbar" aria-label="Filter optics albums">
      <span class="filter-strip__label hud-pixel">SHOW:</span>
      ${filters
        .map(
          (f) => `
            <button
              type="button"
              class="filter-btn hud-pixel"
              data-optics-filter="${f.id}"
              aria-pressed="${f.id === ctx.opticsFilterKind}"
            >
              [${f.label}]
            </button>
          `,
        )
        .join('')}
    </div>

    <div class="album-grid" id="optics-album-grid"></div>
  `;

  const stripEl = pane.querySelector('#optics-highlights-strip');
  if (stripEl) {
    highlightItems.forEach((item, index) => {
      const frameNum = `0${index + 1}A`;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'optics-highlight-card';

      const vp = document.createElement('div');
      vp.className = 'optics-highlight-card__vp';
      vp.appendChild(
        createRetroImage({
          src: item.url,
          alt: item.caption,
          width: 240,
          height: 122,
          pixelStep: 0.62,
          className: 'retro-img--thumb',
          label: frameNum,
          filter: ctx.opticsFilter,
        }),
      );

      const cap = document.createElement('div');
      cap.className = 'optics-highlight-card__cap hud-pixel';
      cap.textContent = `${frameNum} // ${item.caption}`;

      card.append(vp, cap);
      card.addEventListener('click', () => {
        openOpticLightbox({
          src: item.url,
          alt: item.caption,
          caption: item.caption,
          coords: item.location,
          slides: highlightSlides,
          initialIndex: index,
          rollLabel: 'HIGHLIGHT ROLL',
          onStepSfx: ctx.onPlayClickSfx,
        });
      });
      stripEl.appendChild(card);
    });
  }

  pane.querySelectorAll<HTMLButtonElement>('[data-optics-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.opticsFilter as OpticsFilterKind | undefined;
      if (target) ctx.onSelectOpticsFilter(target);
    });
  });

  const grid = pane.querySelector('#optics-album-grid');
  if (grid) {
    if (visibleAlbums.length === 0) {
      grid.innerHTML = `<p class="copy-block copy-muted">Belum ada album di kategori [${ctx.opticsFilterKind}].</p>`;
    } else {
      visibleAlbums.forEach((album, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'album-card bevel-channel dossier-cascade';
        card.style.setProperty('--stagger', String(Math.min(idx, 5)));

        const reelRow = document.createElement('div');
        reelRow.className = 'album-card__reel';

        const railL = document.createElement('span');
        railL.className = 'album-card__sprocket';
        railL.setAttribute('aria-hidden', 'true');

        const coverBox = document.createElement('div');
        coverBox.className = 'album-card__cover bevel-recessed';
        coverBox.appendChild(
          createRetroImage({
            src: album.coverUrl,
            alt: album.title,
            width: 380,
            height: 190,
            pixelStep: 0.6,
            label:
              album.kind === 'post'
                ? 'POST'
                : album.kind === 'album'
                  ? 'ALBUM'
                  : 'ROLL',
            coords: `${String(album.items.length).padStart(2, '0')} EXP`,
            lightbox: false,
            filter: ctx.opticsFilter,
          }),
        );

        const railR = document.createElement('span');
        railR.className = 'album-card__sprocket';
        railR.setAttribute('aria-hidden', 'true');

        reelRow.append(railL, coverBox, railR);

        const body = document.createElement('div');
        body.className = 'album-card__body scanline-weave';
        const badgeCls =
          album.kind === 'post'
            ? 'album-card__badge--post'
            : 'album-card__badge--album';
        const badgeTxt =
          album.kind === 'post'
            ? '[POST]'
            : album.kind === 'album'
              ? '[ALBUM]'
              : '[ROLL]';

        body.innerHTML = `
          <div class="album-card__meta hud-pixel">
            <span class="${badgeCls}">${badgeTxt}</span>
            <span class="album-card__exp">${String(album.items.length).padStart(2, '0')} EXP ▪ ${escapeText(formatDate(album.date))}</span>
          </div>
          <div class="album-card__title hud-pixel">${escapeText(album.title)}</div>
          ${
            album.subtitle
              ? `<div class="album-card__desc">${escapeText(album.subtitle)}</div>`
              : ''
          }
        `;

        card.append(reelRow, body);
        card.addEventListener('click', () => {
          ctx.onOpenOpticsAlbum(album.key);
        });
        grid.appendChild(card);
      });
    }
  }

  return pane;
}

interface RpgRecordEntry {
  id: string;
  category: string;
  slotLabel: string;
  name: string;
  shortName: string;
  qty: string;
  lore: string;
  iconSvg: string;
  corrupted?: boolean;
}

const RPG_EQUIP_SLOTS: readonly RpgRecordEntry[] = [
  {
    id: 'eq-primary',
    category: 'EQUIPPED',
    slotLabel: 'PRIMARY',
    name: 'Go · Rust',
    shortName: 'Go · Rust',
    qty: 'EQP',
    lore: 'Senjata utama untuk backend services, single-binary daemon, dan tooling sistem ber-latensi rendah.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="11" y="2" width="3" height="3" fill="var(--signal-accent)"/><rect x="9" y="4" width="3" height="3" fill="currentColor"/><rect x="7" y="6" width="3" height="3" fill="currentColor"/><rect x="5" y="8" width="3" height="3" fill="currentColor"/><rect x="3" y="10" width="2" height="2" fill="var(--scope-trace)"/><rect x="2" y="12" width="2" height="2" fill="var(--signal-accent)"/><rect x="6" y="11" width="3" height="1" fill="var(--scope-trace)"/><rect x="4" y="8" width="1" height="3" fill="var(--scope-trace)"/></svg>`,
  },
  {
    id: 'eq-secondary',
    category: 'EQUIPPED',
    slotLabel: 'SECONDARY',
    name: 'C++ · Py · TS',
    shortName: 'C++ · Py · TS',
    qty: 'EQP',
    lore: 'Low-level tinkering, eksperimen memori, skrip otomasi cepat, dan antarmuka web tanpa bloat.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="5" y="5" width="6" height="6" fill="var(--scope-trace)"/><rect x="7" y="7" width="2" height="2" fill="var(--signal-accent)"/><rect x="5" y="1" width="1" height="2" fill="currentColor"/><rect x="10" y="1" width="1" height="2" fill="currentColor"/><rect x="5" y="13" width="1" height="2" fill="currentColor"/><rect x="10" y="13" width="1" height="2" fill="currentColor"/><rect x="1" y="5" width="2" height="1" fill="currentColor"/><rect x="1" y="10" width="2" height="1" fill="currentColor"/><rect x="13" y="5" width="2" height="1" fill="currentColor"/><rect x="13" y="10" width="2" height="1" fill="currentColor"/></svg>`,
  },
  {
    id: 'eq-armor',
    category: 'EQUIPPED',
    slotLabel: 'ARMOR',
    name: 'Linux · Docker',
    shortName: 'Linux · Docker',
    qty: 'DEF',
    lore: 'Benteng bare-metal KVM, Docker, Nginx reverse proxy, dan Cloudflare Tunnel untuk self-hosted infra.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M3 2h10v6l-5 6-5-6V2z" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="7" y="4" width="2" height="6" fill="var(--signal-accent)"/><rect x="5" y="6" width="6" height="2" fill="var(--scope-trace)"/></svg>`,
  },
  {
    id: 'eq-core',
    category: 'EQUIPPED',
    slotLabel: 'DATA CORE',
    name: 'Postgres · Redis',
    shortName: 'Postgres · Redis',
    qty: 'MEM',
    lore: 'Inti penyimpanan transaksional PostgreSQL, antrean cepat Redis, MinIO object storage, dan SQLite WAL.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="2" width="10" height="3" fill="var(--scope-trace)"/><rect x="3" y="6" width="10" height="3" fill="currentColor"/><rect x="3" y="10" width="10" height="4" fill="currentColor"/><rect x="10" y="7" width="2" height="1" fill="var(--signal-accent)"/><rect x="10" y="11" width="2" height="1" fill="var(--signal-accent)"/></svg>`,
  },
];

const RPG_SKILLS: readonly RpgRecordEntry[] = [
  {
    id: 'sk-crash',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 01',
    name: 'Crash Recovery',
    shortName: 'Crash Recovery',
    qty: 'PAS',
    lore: 'Menguji ketahanan storage & WAL saat power-loss atau fault injection mendadak.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><polygon points="9,1 4,9 8,9 7,15 12,7 8,7" fill="var(--signal-accent)"/></svg>`,
  },
  {
    id: 'sk-kvm',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 02',
    name: 'Bare-Metal KVM',
    shortName: 'Bare-Metal KVM',
    qty: 'PAS',
    lore: 'Merakit & mengelola node self-hosted langsung di atas Linux KVM tanpa ketergantungan cloud berat.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="3" width="12" height="4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="2" y="9" width="12" height="4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="4" width="2" height="2" fill="var(--scope-trace)"/><rect x="4" y="10" width="2" height="2" fill="var(--signal-accent)"/></svg>`,
  },
  {
    id: 'sk-wal',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 03',
    name: 'WAL Internals',
    shortName: 'WAL Internals',
    qty: 'PAS',
    lore: 'Bongkar mekanisme append-only log, durability, dan pembacaan sub-2ms pada SQLite/P2P store.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="2" width="10" height="12" fill="none" stroke="currentColor" stroke-width="1"/><rect x="5" y="4" width="6" height="1" fill="var(--scope-trace)"/><rect x="5" y="7" width="4" height="1" fill="var(--signal-accent)"/><rect x="5" y="10" width="6" height="1" fill="currentColor"/></svg>`,
  },
  {
    id: 'sk-lofi',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 04',
    name: 'Lofi Sketching',
    shortName: 'Lofi Sketching',
    qty: 'PAS',
    lore: 'Merekam sketsa gitar amatir, puisi singkat, dan zine DIY saat jeda dari terminal.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="6" y="3" width="2" height="9" fill="currentColor"/><rect x="8" y="3" width="4" height="2" fill="var(--signal-accent)"/><rect x="3" y="10" width="4" height="3" fill="var(--scope-trace)"/></svg>`,
  },
  {
    id: 'sk-net',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 05',
    name: 'Packet Tracing',
    shortName: 'Packet Tracing',
    qty: 'PAS',
    lore: 'Melacak routing, reverse proxy, tunnel, dan keanehan jaringan hingga level paket.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="7" width="3" height="2" fill="var(--scope-trace)"/><rect x="6" y="5" width="4" height="6" fill="none" stroke="currentColor" stroke-width="1"/><rect x="11" y="7" width="3" height="2" fill="var(--signal-accent)"/></svg>`,
  },
  {
    id: 'sk-debug',
    category: 'PASSIVE SKILL',
    slotLabel: 'SKILL 06',
    name: '02:00 AM Debug',
    shortName: '02:00 AM Debug',
    qty: 'PAS',
    lore: 'Passive bonus: ketajaman investigasi bug meningkat drastis setelah tengah malam.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="4" y="4" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="7" y="2" width="2" height="2" fill="var(--signal-accent)"/><rect x="7" y="12" width="2" height="2" fill="var(--signal-accent)"/><rect x="7" y="7" width="2" height="2" fill="var(--scope-trace)"/></svg>`,
  },
];

const RPG_KEY_ITEMS: readonly RpgRecordEntry[] = [
  {
    id: 'item-guitar',
    category: 'KEY ITEM',
    slotLabel: 'ITEM 01',
    name: 'BEATEN GUITAR',
    shortName: 'GUITAR',
    qty: 'x1',
    lore: 'Dipakai bikin sketsa gitar lofi amatir jam 1 pagi. Kadang agak fals, tapi jujur.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="11" y="2" width="3" height="2" fill="var(--signal-accent)"/><rect x="10" y="4" width="2" height="2" fill="currentColor"/><rect x="8" y="6" width="2" height="2" fill="currentColor"/><rect x="4" y="8" width="5" height="5" fill="currentColor"/><rect x="3" y="9" width="7" height="4" fill="currentColor"/><rect x="5" y="10" width="2" height="2" fill="#06080b"/><rect x="2" y="12" width="3" height="2" fill="var(--scope-trace)"/></svg>`,
  },
  {
    id: 'item-tape',
    category: 'KEY ITEM',
    slotLabel: 'ITEM 02',
    name: 'MOM JEANS. TAPE',
    shortName: 'TAPE',
    qty: 'x1',
    lore: 'Kaset pemulih sanity (+20% fokus saat sesi debugging atau begadang panjang).',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="4" width="12" height="8" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="4" y="6" width="3" height="3" fill="var(--scope-trace)"/><rect x="9" y="6" width="3" height="3" fill="var(--scope-trace)"/><rect x="5" y="7" width="1" height="1" fill="#06080b"/><rect x="10" y="7" width="1" height="1" fill="#06080b"/><rect x="5" y="10" width="6" height="1" fill="var(--signal-accent)"/></svg>`,
  },
  {
    id: 'item-zine',
    category: 'KEY ITEM',
    slotLabel: 'ITEM 03',
    name: 'DIY ZINE & POEMS',
    shortName: 'ZINE',
    qty: 'x9',
    lore: 'Kumpulan esai, puisi, dan coretan zine pribadi—tersimpan rapi di pintu WRITING & [MISC].',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="8" y="3" width="6" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="5" width="3" height="1" fill="var(--signal-accent)"/><rect x="4" y="7" width="3" height="1" fill="var(--scope-trace)"/><rect x="4" y="9" width="2" height="1" fill="currentColor"/><rect x="9" y="5" width="3" height="1" fill="var(--scope-trace)"/><rect x="9" y="7" width="3" height="1" fill="currentColor"/><rect x="9" y="9" width="3" height="1" fill="currentColor"/></svg>`,
  },
  {
    id: 'item-camera',
    category: 'KEY ITEM',
    slotLabel: 'ITEM 04',
    name: 'FILM OPTICS',
    shortName: 'OPTICS',
    qty: 'x1',
    lore: 'Kamera untuk foto jalanan, pantai senja, dan apa saja—"anything but the good ones".',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="3" width="4" height="2" fill="currentColor"/><rect x="2" y="5" width="12" height="8" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="6" y="7" width="4" height="4" fill="var(--scope-trace)"/><rect x="7" y="8" width="2" height="2" fill="#06080b"/><rect x="11" y="6" width="2" height="1" fill="var(--signal-accent)"/></svg>`,
  },
  {
    id: 'item-coffee',
    category: 'CONSUMABLE',
    slotLabel: 'ITEM 05',
    name: 'BLACK COFFEE',
    shortName: 'COFFEE',
    qty: 'x99',
    lore: 'Item wajib sebelum membuka terminal Linux atau memburu bug crash-consistency.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="2" width="1" height="2" fill="var(--signal-accent)"/><rect x="8" y="1" width="1" height="3" fill="var(--signal-accent)"/><rect x="3" y="5" width="8" height="8" fill="currentColor"/><rect x="4" y="6" width="6" height="2" fill="#06080b"/><rect x="11" y="6" width="2" height="1" fill="currentColor"/><rect x="12" y="7" width="1" height="3" fill="currentColor"/><rect x="11" y="10" width="2" height="1" fill="currentColor"/><rect x="3" y="13" width="8" height="1" fill="var(--scope-trace)"/></svg>`,
  },
  {
    id: 'item-corrupt-1',
    category: 'CORRUPTED SECTOR',
    slotLabel: 'SLOT 06',
    name: '[REDACTED]',
    shortName: '[???]',
    qty: '--',
    lore: 'SECTOR CORRUPTED // Memori terlalu kabur untuk dibaca. Mungkin tersimpan di kaset lain.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="4" width="10" height="2" fill="var(--read-muted)" opacity="0.4"/><rect x="5" y="8" width="6" height="2" fill="var(--signal-accent)" opacity="0.55"/><rect x="2" y="11" width="8" height="1" fill="var(--read-muted)" opacity="0.35"/></svg>`,
    corrupted: true,
  },
  {
    id: 'item-corrupt-2',
    category: 'CORRUPTED SECTOR',
    slotLabel: 'SLOT 07',
    name: '[STATIC NOISE]',
    shortName: '[???]',
    qty: '--',
    lore: 'SIGNAL LOST // Hanya derau analog dan jam 02:41 WIB yang berulang.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="5" width="8" height="1" fill="var(--read-muted)" opacity="0.4"/><rect x="6" y="8" width="8" height="2" fill="var(--scope-trace)" opacity="0.35"/><rect x="4" y="11" width="5" height="1" fill="var(--signal-accent)" opacity="0.45"/></svg>`,
    corrupted: true,
  },
  {
    id: 'item-corrupt-3',
    category: 'CORRUPTED SECTOR',
    slotLabel: 'SLOT 08',
    name: '[EMPTY BAY]',
    shortName: '[???]',
    qty: '--',
    lore: 'SLOT KOSONG // Belum ada item baru yang ditemukan di ruang ini.',
    iconSvg: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><rect x="4" y="7" width="8" height="2" fill="var(--read-muted)" opacity="0.3"/></svg>`,
    corrupted: true,
  },
];

const RPG_ALL_RECORDS: readonly RpgRecordEntry[] = [
  ...RPG_EQUIP_SLOTS,
  ...RPG_SKILLS,
  ...RPG_KEY_ITEMS,
];

function renderCompactStat(key: string, val: number, filled: number, hot = false): string {
  const segs = Array.from({ length: 6 }, (_, i) => {
    const on = i < filled;
    const isHot = hot || (on && i === 5 && val >= 17);
    return `<span class="rpg-mini-meter__seg" data-on="${on}" data-hot="${isHot}"></span>`;
  }).join('');
  return `
    <div class="rpg-stat-pair hud-pixel">
      <span class="rpg-stat-pair__key">${key}</span>
      <span class="rpg-stat-pair__val${hot ? ' rpg-stat-pair__val--hot' : ''}">${String(val).padStart(2, '0')}</span>
      <span class="rpg-mini-meter" aria-hidden="true">${segs}</span>
    </div>
  `;
}

function renderAboutView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane wipe-in';

  const ravifPortrait =
    ctx.optics.find((o) => o.url.includes('portrait-ravif')) ??
    DEFAULT_CURATED_PORTRAIT;

  const initialRecord = RPG_EQUIP_SLOTS[0];

  pane.innerHTML = `
    <div class="rpg-board">
      <!-- 1. TOP VITALS BAR -->
      <header class="rpg-vitals rpg-panel-box bevel-channel scanline-weave">
        <div class="rpg-vitals__emblem bevel-recessed" aria-hidden="true">
          <svg viewBox="0 0 16 16" shape-rendering="crispEdges">
            <polygon points="8,2 14,7 8,14 2,7" fill="var(--signal-accent)"/>
            <rect x="7" y="5" width="2" height="5" fill="#07080a"/>
          </svg>
        </div>

        <div class="rpg-vitals__bars">
          <div class="rpg-bar-row hud-pixel">
            <span class="rpg-bar-row__lbl rpg-bar-row__lbl--hp">SANITY</span>
            <span class="rpg-bar-track bevel-recessed"><span class="rpg-bar-fill rpg-bar-fill--hp" style="width: 84%;"></span></span>
            <span class="rpg-bar-row__num">84/100</span>
          </div>
          <div class="rpg-bar-row hud-pixel">
            <span class="rpg-bar-row__lbl rpg-bar-row__lbl--mp">FOCUS</span>
            <span class="rpg-bar-track bevel-recessed"><span class="rpg-bar-fill rpg-bar-fill--mp" style="width: 94%;"></span></span>
            <span class="rpg-bar-row__num">94/100</span>
          </div>
        </div>

        <div class="rpg-vitals__id">
          <h1 class="rpg-vitals__title hud-pixel">SUBJECT: RAVIF // SUPERPOSER</h1>
          <div class="rpg-vitals__sub hud-pixel">
            CLASS: BACKEND &amp; SYSTEMS ▪ WIB UTC+7 ▪ [AWAKE]
          </div>
        </div>

        <div class="rpg-vitals__file hud-pixel">FILE // 001-RVF</div>
      </header>

      <!-- 2. MAIN TWO-COLUMN PSYCHO-HORROR RPG GRID -->
      <div class="rpg-columns">
        <!-- LEFT PANEL: PORTRAIT + STATISTICS + QUEST + SKILLS -->
        <section class="rpg-panel-box bevel-channel scanline-weave">
          <div class="rpg-panel-head steel-plate hud-pixel">
            <span>▪ SUBJECT // STATUS</span>
            <span class="rpg-panel-head__tag">LV.24</span>
          </div>

          <div class="rpg-status-split">
            <div class="rpg-portrait-wrap">
              <div class="rpg-portrait-frame bevel-recessed" id="rpg-portrait-slot"></div>
              <div class="rpg-portrait-bar bevel-recessed">
                <span class="rpg-portrait-bar__lens hud-pixel">LENS: ${ctx.opticsFilter.toUpperCase()}</span>
                <button
                  type="button"
                  class="rpg-lens-btn bevel-raised hud-pixel"
                  id="btn-rpg-lens"
                >
                  [SWITCH »]
                </button>
              </div>
            </div>

            <div class="rpg-stats-col">
              <div class="rpg-section-lbl hud-pixel">
                <span>STATISTICS</span>
                <span class="rpg-section-lbl__key">[X]</span>
              </div>
              <div class="rpg-stats-grid">
                ${renderCompactStat('SYS', 18, 6)}
                ${renderCompactStat('NET', 16, 5)}
                ${renderCompactStat('OPS', 15, 5)}
                ${renderCompactStat('DBG', 17, 6)}
                ${renderCompactStat('ART', 14, 4)}
                ${renderCompactStat('CAF', 99, 6, true)}
              </div>

              <div class="rpg-quest-well bevel-recessed">
                <div class="rpg-quest-well__head hud-pixel">
                  <span>MAIN QUEST</span>
                  <span>[ACTIVE]</span>
                </div>
                <p class="rpg-quest-well__text">
                  Crash-consistency &amp; power-loss fault injection on P2P CRDT storage
                  (<code>iroh_blobs</code>, <code>Automerge</code>).
                </p>
              </div>

              <p class="rpg-lore-mini">
                Takes software apart on bare metal. Outside code: poems, DIY zines,
                dusk optics &amp; amateur lofi guitar.
              </p>
            </div>
          </div>

          <div class="dotted-rail-h" aria-hidden="true"></div>

          <div class="rpg-section-lbl hud-pixel">
            <span>PASSIVE SKILLS / TRAITS</span>
            <span class="rpg-section-lbl__key">[Y]</span>
          </div>

          <div class="rpg-skills-grid">
            ${RPG_SKILLS.map(
              (sk) => `
                <button
                  type="button"
                  class="rpg-skill-btn"
                  data-rpg-record="${sk.id}"
                  data-selected="false"
                >
                  <span class="rpg-skill-btn__icon">${sk.iconSvg}</span>
                  <span class="rpg-skill-btn__name hud-pixel">${escapeText(sk.name)}</span>
                </button>
              `,
            ).join('')}
          </div>
        </section>

        <!-- RIGHT COLUMN: EQUIPMENT + KEY ITEMS GRID + EXAMINE INSPECTOR -->
        <div class="rpg-right-stack">
          <section class="rpg-panel-box bevel-channel scanline-weave">
            <div class="rpg-panel-head steel-plate hud-pixel">
              <span>▪ EQUIPMENT // LOADOUT</span>
              <span class="rpg-panel-head__tag">4 SLOTS</span>
            </div>

            <div class="rpg-equip-grid">
              ${RPG_EQUIP_SLOTS.map(
                (slot, idx) => `
                  <button
                    type="button"
                    class="rpg-equip-slot"
                    data-rpg-record="${slot.id}"
                    data-selected="${idx === 0}"
                  >
                    <span class="rpg-equip-slot__icon">${slot.iconSvg}</span>
                    <span class="rpg-equip-slot__body">
                      <span class="rpg-equip-slot__lbl hud-pixel">${slot.slotLabel}</span>
                      <span class="rpg-equip-slot__name hud-pixel">${escapeText(slot.shortName)}</span>
                    </span>
                    <span class="rpg-equip-slot__qty hud-pixel">${slot.qty}</span>
                  </button>
                `,
              ).join('')}
            </div>
          </section>

          <section class="rpg-panel-box bevel-channel scanline-weave">
            <div class="rpg-panel-head steel-plate hud-pixel">
              <span>▪ KEY ITEMS // INVENTORY</span>
              <span class="rpg-panel-head__tag">5 / 8</span>
            </div>

            <div class="rpg-inv-grid">
              ${RPG_KEY_ITEMS.map(
                (item) => `
                  <button
                    type="button"
                    class="rpg-inv-cell${item.corrupted ? ' rpg-inv-cell--corrupt' : ''}"
                    data-rpg-record="${item.id}"
                    data-selected="false"
                  >
                    <span class="rpg-inv-cell__icon">${item.iconSvg}</span>
                    <span class="rpg-inv-cell__name hud-pixel">${escapeText(item.shortName)}</span>
                    <span class="rpg-inv-cell__qty hud-pixel">${item.qty}</span>
                  </button>
                `,
              ).join('')}
            </div>
          </section>

          <section class="rpg-panel-box bevel-channel rpg-examine-box">
            <div class="rpg-panel-head steel-plate hud-pixel">
              <span>▪ EXAMINE // RECORD</span>
              <span class="rpg-panel-head__tag" id="rpg-examine-cat">${initialRecord.category}</span>
            </div>
            <div class="rpg-examine-body">
              <div class="rpg-examine-icon bevel-recessed" id="rpg-examine-icon">
                ${initialRecord.iconSvg}
              </div>
              <div class="rpg-examine-copy">
                <div class="rpg-examine-title hud-pixel" id="rpg-examine-title">
                  ${initialRecord.slotLabel} // ${escapeText(initialRecord.name)}
                </div>
                <p class="rpg-examine-lore" id="rpg-examine-lore">
                  ${escapeText(initialRecord.lore)}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- Mobile Popup Inspector for EXAMINE // RECORD -->
      <div class="rpg-examine-backdrop" id="rpg-examine-backdrop" hidden>
        <div
          class="rpg-examine-modal bevel-channel glitch-popup-in"
          id="rpg-examine-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rpg-pop-title"
        >
          <div class="rpg-panel-head steel-plate hud-pixel rpg-examine-modal__head">
            <span>▪ EXAMINE // <span id="rpg-pop-cat">${initialRecord.category}</span></span>
            <button
              type="button"
              class="rpg-examine-close hud-pixel"
              id="btn-rpg-pop-close"
              aria-label="Close examine record"
            >
              X
            </button>
          </div>
          <div class="rpg-examine-body rpg-examine-modal__body scanline-weave">
            <div class="rpg-examine-icon bevel-recessed" id="rpg-pop-icon">
              ${initialRecord.iconSvg}
            </div>
            <div class="rpg-examine-copy">
              <div class="rpg-examine-title hud-pixel" id="rpg-pop-title">
                ${initialRecord.slotLabel} // ${escapeText(initialRecord.name)}
              </div>
              <p class="rpg-examine-lore" id="rpg-pop-lore">
                ${escapeText(initialRecord.lore)}
              </p>
            </div>
          </div>
          <div class="rpg-examine-modal__foot">
            <button type="button" class="action-btn hud-pixel" id="btn-rpg-pop-ok">
              [CLOSE]
            </button>
          </div>
        </div>
      </div>

      <!-- 3. BOTTOM QUICK ACTION DOCK -->
      <div class="rpg-dock">
        <a
          href="https://github.com/ravifposeur"
          target="_blank"
          rel="noopener noreferrer"
          class="action-btn hud-pixel"
        >
          <span class="action-btn__accent">»</span>
          <span>GITHUB</span>
        </a>
        <a
          href="https://www.linkedin.com/in/ravifgayuhwicaksono/"
          target="_blank"
          rel="noopener noreferrer"
          class="action-btn hud-pixel"
        >
          <span class="action-btn__accent">»</span>
          <span>LINKEDIN</span>
        </a>
        <a
          href="mailto:ravifgayuhwicaksono@gmail.com"
          class="action-btn hud-pixel"
        >
          <span class="action-btn__accent">»</span>
          <span>EMAIL</span>
        </a>
        <button
          type="button"
          class="action-btn hud-pixel"
          id="btn-copy-email"
        >
          <span class="action-btn__accent">▪</span>
          <span>[COPY EMAIL]</span>
        </button>
      </div>
    </div>
  `;

  const portraitSlot = pane.querySelector('#rpg-portrait-slot');
  if (portraitSlot) {
    portraitSlot.appendChild(
      createRetroImage({
        src: ravifPortrait.url,
        alt: ravifPortrait.caption,
        width: 340,
        height: 425,
        pixelStep: 0.62,
        coords: ravifPortrait.location || 'SUBJECT // RAVIF',
        caption: ravifPortrait.caption,
        lightbox: true,
        filter: ctx.opticsFilter,
      }),
    );
  }

  pane.querySelector('#btn-rpg-lens')?.addEventListener('click', () => {
    ctx.onCycleOpticsFilter();
  });

  pane.querySelector('#btn-copy-email')?.addEventListener('click', () => {
    ctx.onCopyEmail();
  });

  const exCat = pane.querySelector<HTMLElement>('#rpg-examine-cat');
  const exIcon = pane.querySelector<HTMLElement>('#rpg-examine-icon');
  const exTitle = pane.querySelector<HTMLElement>('#rpg-examine-title');
  const exLore = pane.querySelector<HTMLElement>('#rpg-examine-lore');

  const popBackdrop = pane.querySelector<HTMLElement>('#rpg-examine-backdrop');
  const popModal = pane.querySelector<HTMLElement>('#rpg-examine-modal');
  const popCat = pane.querySelector<HTMLElement>('#rpg-pop-cat');
  const popIcon = pane.querySelector<HTMLElement>('#rpg-pop-icon');
  const popTitle = pane.querySelector<HTMLElement>('#rpg-pop-title');
  const popLore = pane.querySelector<HTMLElement>('#rpg-pop-lore');

  const isMobileViewport = (): boolean =>
    window.matchMedia('(max-width: 839px)').matches;

  const closePopup = (): void => {
    if (popBackdrop) popBackdrop.hidden = true;
  };

  const openPopup = (): void => {
    if (!popBackdrop || !popModal) return;
    popBackdrop.hidden = false;
    popModal.classList.remove('glitch-popup-in');
    void popModal.offsetWidth;
    popModal.classList.add('glitch-popup-in');
  };

  pane.querySelector('#btn-rpg-pop-close')?.addEventListener('click', () => {
    ctx.onPlayClickSfx();
    closePopup();
  });

  pane.querySelector('#btn-rpg-pop-ok')?.addEventListener('click', () => {
    ctx.onPlayClickSfx();
    closePopup();
  });

  popBackdrop?.addEventListener('click', (e) => {
    if (e.target === popBackdrop) {
      ctx.onPlayClickSfx();
      closePopup();
    }
  });

  const handleEscape = (e: KeyboardEvent): void => {
    if (!pane.isConnected) {
      window.removeEventListener('keydown', handleEscape);
      return;
    }
    if (e.key === 'Escape' && popBackdrop && !popBackdrop.hidden) {
      closePopup();
    }
  };
  window.addEventListener('keydown', handleEscape);

  const selectRecord = (
    recordId: string,
    playSfx: boolean,
    fromClick = false,
  ): void => {
    const rec = RPG_ALL_RECORDS.find((r) => r.id === recordId);
    if (!rec) return;
    if (playSfx) ctx.onPlayClickSfx();
    pane
      .querySelectorAll<HTMLButtonElement>('[data-rpg-record]')
      .forEach((btn) => {
        btn.dataset.selected = String(btn.dataset.rpgRecord === recordId);
      });
    const titleText = `${rec.slotLabel} // ${rec.name}`;
    if (exCat) exCat.textContent = rec.category;
    if (exIcon) exIcon.innerHTML = rec.iconSvg;
    if (exTitle) exTitle.textContent = titleText;
    if (exLore) exLore.textContent = rec.lore;

    if (popCat) popCat.textContent = rec.category;
    if (popIcon) popIcon.innerHTML = rec.iconSvg;
    if (popTitle) popTitle.textContent = titleText;
    if (popLore) popLore.textContent = rec.lore;

    if (fromClick && isMobileViewport()) {
      openPopup();
    }
  };

  pane
    .querySelectorAll<HTMLButtonElement>('[data-rpg-record]')
    .forEach((btn) => {
      const id = btn.dataset.rpgRecord;
      if (!id) return;
      btn.addEventListener('mouseenter', () => selectRecord(id, false, false));
      btn.addEventListener('focus', () => selectRecord(id, false, false));
      btn.addEventListener('click', () => selectRecord(id, true, true));
    });

  return pane;
}

function sanitizeGuestbookUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function renderGuestbookView(ctx: ViewRenderContext): HTMLElement {
  const pane = document.createElement('main');
  pane.className = 'primary-pane wipe-in';

  let selectedMood: string = GUESTBOOK_MOODS[0];

  pane.innerHTML = `
    ${renderBannerHtml(
      'GUESTBOOK',
      `${String(ctx.guestbook.length).padStart(2, '0')} SIGNALS`,
      'Arsip buletin & transmisi pengunjung. Baca catatan masuk atau klik tombol di bawah untuk meninggalkan jejak.',
    )}

    <div class="gb-toolbar bevel-recessed">
      <button
        type="button"
        class="action-btn gb-open-btn hud-pixel"
        id="btn-gb-open-composer"
      >
        <span class="action-btn__accent">+</span>
        <span>[+ SIGN GUESTBOOK]</span>
      </button>

      <span class="gb-toolbar__meta hud-pixel">
        ARCHIVE ▪ ${String(ctx.guestbook.length).padStart(2, '0')} SIGNALS
      </span>
    </div>

    <div class="gb-list" id="gb-list"></div>

    <!-- TRANSMIT.EXE Popup Composer -->
    <div class="gb-modal-backdrop" id="gb-composer-backdrop" hidden>
      <div
        class="gb-modal-wrap glitch-popup-in"
        id="gb-composer-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gb-modal-title"
      >
        <div class="gb-modal-ear hud-pixel" aria-hidden="true">TRANSMIT.EXE</div>

        <form class="gb-form bevel-channel" id="gb-form" novalidate>
          <div class="gb-form__head steel-plate hud-pixel">
            <span id="gb-modal-title">▪ LOG TRANSMISSION</span>
            <button
              type="button"
              class="gb-modal-close hud-pixel"
              id="btn-gb-close-composer"
              aria-label="Close guestbook composer"
            >
              X
            </button>
          </div>

          <div class="gb-form__body scanline-weave">
            <div class="gb-row-2">
              <div class="gb-field">
                <label class="gb-label hud-pixel" for="gb-name">NAME / HANDLE (1..32)</label>
                <input
                  id="gb-name"
                  type="text"
                  maxlength="32"
                  class="gb-input"
                  required
                  placeholder="e.g. night_owl"
                />
              </div>
              <div class="gb-field">
                <label class="gb-label hud-pixel" for="gb-url">WEBSITE (OPTIONAL)</label>
                <input
                  id="gb-url"
                  type="url"
                  maxlength="120"
                  class="gb-input"
                  placeholder="https://yoursite.space"
                />
              </div>
            </div>

            <div class="gb-field">
              <span class="gb-label hud-pixel">MOOD TAG</span>
              <div class="gb-moods" role="group" aria-label="Choose mood tag">
                ${GUESTBOOK_MOODS.map(
                  (m, idx) => `
                    <button
                      type="button"
                      class="gb-mood-btn hud-pixel"
                      data-mood="${m}"
                      aria-pressed="${idx === 0}"
                    >
                      [${m}]
                    </button>
                  `,
                ).join('')}
              </div>
            </div>

            <div class="gb-field">
              <div class="gb-label-row">
                <label class="gb-label hud-pixel" for="gb-message">MESSAGE (1..280)</label>
                <span class="gb-label hud-pixel" id="gb-count">0 / 280</span>
              </div>
              <textarea
                id="gb-message"
                maxlength="280"
                class="gb-textarea"
                required
                placeholder="say hi, drop a song recommendation, or leave a ghost signal..."
              ></textarea>
            </div>

            <div class="gb-trap" aria-hidden="true">
              <label for="gb-trap">Leave empty</label>
              <input id="gb-trap" type="text" tabindex="-1" autocomplete="off" />
            </div>

            <div id="gb-feedback" class="gb-feedback hud-pixel" hidden></div>

            <div class="gb-form__foot">
              <span class="gb-label hud-pixel">RATE LIMIT: 3 / 10 MIN</span>
              <div class="gb-form__actions">
                <button type="button" class="action-btn hud-pixel" id="btn-gb-cancel">
                  <span>[CANCEL]</span>
                </button>
                <button type="submit" class="action-btn hud-pixel" id="btn-gb-submit">
                  <span class="action-btn__accent">»</span>
                  <span>[TRANSMIT]</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  const backdrop = pane.querySelector<HTMLElement>('#gb-composer-backdrop')!;
  const modal = pane.querySelector<HTMLElement>('#gb-composer-modal')!;
  const form = pane.querySelector<HTMLFormElement>('#gb-form')!;
  const nameEl = pane.querySelector<HTMLInputElement>('#gb-name')!;
  const urlEl = pane.querySelector<HTMLInputElement>('#gb-url')!;
  const msgEl = pane.querySelector<HTMLTextAreaElement>('#gb-message')!;
  const trapEl = pane.querySelector<HTMLInputElement>('#gb-trap')!;
  const countEl = pane.querySelector<HTMLElement>('#gb-count')!;
  const feedbackEl = pane.querySelector<HTMLElement>('#gb-feedback')!;
  const submitBtn = pane.querySelector<HTMLButtonElement>('#btn-gb-submit')!;
  const listEl = pane.querySelector<HTMLElement>('#gb-list')!;

  const openComposer = (): void => {
    ctx.onPlayClickSfx();
    backdrop.hidden = false;
    modal.classList.remove('glitch-popup-in');
    void modal.offsetWidth;
    modal.classList.add('glitch-popup-in');
    nameEl.focus();
  };

  const closeComposer = (): void => {
    ctx.onPlayClickSfx();
    backdrop.hidden = true;
  };

  const renderList = (): void => {
    listEl.innerHTML = '';
    const indexed = ctx.guestbook.map((item, idx) => ({
      item,
      seq: String(ctx.guestbook.length - idx).padStart(3, '0'),
    }));

    if (indexed.length === 0) {
      listEl.innerHTML = `<p class="copy-block copy-muted">Belum ada transmisi masuk. Tekan [+ SIGN GUESTBOOK] untuk menulis.</p>`;
      return;
    }

    indexed.forEach(({ item, seq }, idx) => {
      const moodKey = item.mood.toUpperCase();
      const card = document.createElement('article');
      card.className = 'gb-card bevel-channel dossier-cascade';
      card.dataset.mood = moodKey;
      card.style.setProperty('--stagger', String(Math.min(idx, 5)));
      const safeUrl = sanitizeGuestbookUrl(item.site_url);
      card.innerHTML = `
        <div class="gb-card__head steel-plate">
          <div class="gb-card__id">
            <span class="gb-card__num hud-pixel">#${seq}</span>
            <span class="gb-card__sender hud-pixel">${escapeText(item.name)}</span>
          </div>
          <div class="gb-card__meta hud-pixel">
            <span class="tag-badge gb-mood-badge">[${escapeText(moodKey)}]</span>
            <span>${escapeText(formatDate(item.created_at))}</span>
          </div>
        </div>
        <div class="gb-card__body scanline-weave">
          <p class="gb-card__msg">${escapeText(item.message)}</p>
          ${
            safeUrl
              ? `<a class="md-link hud-pixel" style="font-size: 12px;" href="${escapeText(safeUrl)}" target="_blank" rel="noopener noreferrer">» ${escapeText(safeUrl)}</a>`
              : ''
          }
        </div>
      `;
      listEl.appendChild(card);
    });
  };

  renderList();

  pane
    .querySelector('#btn-gb-open-composer')
    ?.addEventListener('click', openComposer);
  pane
    .querySelector('#btn-gb-close-composer')
    ?.addEventListener('click', closeComposer);
  pane
    .querySelector('#btn-gb-cancel')
    ?.addEventListener('click', closeComposer);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeComposer();
    }
  });

  const handleEscape = (e: KeyboardEvent): void => {
    if (!pane.isConnected) {
      window.removeEventListener('keydown', handleEscape);
      return;
    }
    if (e.key === 'Escape' && !backdrop.hidden) {
      closeComposer();
    }
  };
  window.addEventListener('keydown', handleEscape);

  pane.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.onPlayClickSfx();
      selectedMood = btn.dataset.mood ?? GUESTBOOK_MOODS[0];
      pane.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
    });
  });

  msgEl.addEventListener('input', () => {
    countEl.textContent = `${msgEl.value.length} / 280`;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = nameEl.value.trim();
    const message = msgEl.value.trim();
    const site_url = urlEl.value.trim();

    if (!name || !message) {
      feedbackEl.hidden = false;
      feedbackEl.className = 'gb-feedback gb-feedback--err hud-pixel';
      feedbackEl.textContent = '▪ NAME & MESSAGE REQUIRED';
      return;
    }

    submitBtn.disabled = true;
    feedbackEl.hidden = false;
    feedbackEl.className = 'gb-feedback hud-pixel';
    feedbackEl.textContent = '▪ TRANSMITTING SIGNAL...';

    try {
      await ctx.onSubmitGuestbook({
        name,
        message,
        mood: selectedMood,
        site_url: site_url || undefined,
        trap: trapEl.value,
      });
    } catch (err) {
      feedbackEl.className = 'gb-feedback gb-feedback--err hud-pixel';
      feedbackEl.textContent = `▪ ${
        err instanceof Error ? err.message.toUpperCase() : 'TRANSMISSION FAILED'
      }`;
      submitBtn.disabled = false;
    }
  });

  return pane;
}

export function renderStageView(
  container: HTMLElement,
  ctx: ViewRenderContext,
): void {
  container.innerHTML = '';

  if (ctx.activeArticle) {
    container.appendChild(renderArticleReader(ctx, ctx.activeArticle));
    return;
  }

  switch (ctx.activeTab) {
    case 'PROJECTS':
      container.appendChild(renderProjectsView(ctx));
      break;
    case 'WRITING':
      container.appendChild(renderWritingView(ctx));
      break;
    case 'OPTICS':
      container.appendChild(renderOpticsView(ctx));
      break;
    case 'ABOUT':
      container.appendChild(renderAboutView(ctx));
      break;
    case 'GUESTBOOK':
      container.appendChild(renderGuestbookView(ctx));
      break;
    case 'INDEX':
    default:
      container.appendChild(renderIndexView(ctx));
      break;
  }
}
