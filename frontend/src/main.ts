import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';

import './styles/tokens.css';
import './styles/textures.css';
import './styles/chassis.css';
import './styles/views.css';
import './styles/motion.css';
import './styles/overhang.css';
import './styles/console.css';
import './styles/responsive.css';

import {
  fetchAlbums,
  fetchEntries,
  fetchEntryBySlug,
  fetchOptics,
  fetchUpdates,
  getClientStatus,
  onClientStatusChange,
  type AlbumItem,
  type ClientStatus,
  type Entry,
  type OpticItem,
  type UpdateItem,
} from './api/client';
import {
  createAudioDeck,
  type AudioDeck,
  type AudioDeckState,
} from './engine/audio-deck';
import { runBootWipe } from './engine/boot-wipe';
import {
  createRetroImage,
  OPTICS_FILTERS,
  setGlobalOpticsFilter,
  type OpticsFilter,
} from './engine/retro-image';
import { renderConsoleView } from './views/console';
import {
  mountOverhangModule,
  type OverhangController,
} from './views/overhang';
import {
  buildOpticsAlbums,
  refreshFloatingUpdatesList,
  renderFloatingUpdates,
  renderLowerBody,
  updateFloatingUpdatesState,
  type NavTabId,
  type OpticsFilterKind,
  type WritingFilter,
} from './views/render-views';

interface ConsoleState {
  optics: OpticsFilter;
  motion: 'on' | 'off';
  audio: 'off' | 'on';
  gameOpen: boolean;
  logsOpen: boolean;
  consoleOpen: boolean;
  activeTab: NavTabId;
  writingFilter: WritingFilter;
  opticsFilterKind: OpticsFilterKind;
  activeOpticsAlbumKey: string | null;
  activeArticle: Entry | null;
}

const NAV_TABS: readonly NavTabId[] = [
  'INDEX',
  'PROJECTS',
  'WRITING',
  'OPTICS',
  'ABOUT',
];

const SITE_ORIGIN = 'https://superposer.space';

const TAB_PATHS: Record<NavTabId, string> = {
  INDEX: '/',
  PROJECTS: '/projects',
  WRITING: '/writing',
  OPTICS: '/optics',
  ABOUT: '/about',
};

const TAB_META_DESCRIPTIONS: Record<NavTabId, string> = {
  INDEX:
    "superposer (superposer.space) — Ravif's digital house & archival console: backend systems, Linux & networking, essays, street photography, and lofi experiments.",
  PROJECTS:
    'Backend systems, networking tools, Linux internals, and resilient self-hosted engineering logs by superposer.',
  WRITING:
    'Essays, technical notes, music thoughts, and casual dispatches archived on superposer.',
  OPTICS:
    'Street and architectural photography rendered through a 2002 Bayer 4x4 optics filter on superposer.',
  ABOUT:
    'Ravif (superposer) — backend & systems engineer into Linux, networking, self-hosted infra, essays, and lofi guitar sketches.',
};

interface ParsedRoute {
  consoleOpen: boolean;
  tab: NavTabId;
  entrySlug: string | null;
  opticsAlbumKey: string | null;
}

function parsePathname(pathname: string): ParsedRoute {
  const trimmed = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (trimmed === '/console') {
    return { consoleOpen: true, tab: 'INDEX', entrySlug: null, opticsAlbumKey: null };
  }
  if (trimmed === '/projects') {
    return { consoleOpen: false, tab: 'PROJECTS', entrySlug: null, opticsAlbumKey: null };
  }
  if (trimmed === '/writing') {
    return { consoleOpen: false, tab: 'WRITING', entrySlug: null, opticsAlbumKey: null };
  }
  if (trimmed === '/optics') {
    return { consoleOpen: false, tab: 'OPTICS', entrySlug: null, opticsAlbumKey: null };
  }
  if (trimmed === '/about') {
    return { consoleOpen: false, tab: 'ABOUT', entrySlug: null, opticsAlbumKey: null };
  }
  for (const [prefix, kind] of [
    ['/optics/post/', 'post'],
    ['/optics/album/', 'album'],
    ['/optics/roll/', 'roll'],
  ] as const) {
    if (trimmed.startsWith(prefix)) {
      const slug = decodeURIComponent(trimmed.slice(prefix.length)).trim();
      if (slug) {
        return {
          consoleOpen: false,
          tab: 'OPTICS',
          entrySlug: null,
          opticsAlbumKey: `${kind}:${slug}`,
        };
      }
    }
  }
  if (trimmed.startsWith('/entry/')) {
    const slug = decodeURIComponent(trimmed.slice('/entry/'.length)).trim();
    if (slug) {
      return { consoleOpen: false, tab: 'WRITING', entrySlug: slug, opticsAlbumKey: null };
    }
  }
  return { consoleOpen: false, tab: 'INDEX', entrySlug: null, opticsAlbumKey: null };
}

function albumKeyToPath(key: string): string {
  const idx = key.indexOf(':');
  if (idx <= 0) return '/optics';
  const kind = key.slice(0, idx);
  const slug = encodeURIComponent(key.slice(idx + 1));
  if (kind === 'post' || kind === 'album' || kind === 'roll') {
    return `/optics/${kind}/${slug}`;
  }
  return '/optics';
}

const TAB_HEADLINES: Record<NavTabId, string> = {
  INDEX: 'WELCOME TO MY CORNER',
  PROJECTS: 'THE SERIOUS SIDE',
  WRITING: 'WORDS ON EVERYTHING',
  OPTICS: 'MY CAMERA ROLL',
  ABOUT: 'ITS THE REAL ME',
};

const TAB_SUBTEXTS: Record<NavTabId, string> = {
  INDEX: 'u landed on my digital house. feel free to click around, youre welcome.',
  PROJECTS:
    'me tinkering with backend, infra, networking, and things that shouldnt crash.',
  WRITING:
    'i love everything—music essays, personal notes, and random pop culture stuff.',
  OPTICS:
    'just my own shots, slapped a pixel filter so it blends with this web vibe.',
  ABOUT:
    'human behind superposer. kindly contact me if u wanna chat or build stuff.',
};

const state: ConsoleState = {
  optics: 'steel',
  motion: 'on',
  audio: 'off',
  gameOpen: false,
  logsOpen: typeof window !== 'undefined' ? window.innerWidth >= 1520 : true,
  consoleOpen:
    typeof window !== 'undefined'
      ? window.location.pathname === '/console'
      : false,
  activeTab: 'INDEX',
  writingFilter: 'ALL',
  opticsFilterKind: 'ALL',
  activeOpticsAlbumKey: null,
  activeArticle: null,
};

let cachedEntries: Entry[] = [];
let cachedUpdates: UpdateItem[] = [];
let cachedOptics: OpticItem[] = [];
let cachedAlbums: AlbumItem[] = [];
let lastOpticsSig = '';
let audioDeck: AudioDeck | null = null;
let overhangCtrl: OverhangController | null = null;

function formatWibTime(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.hour}:${map.minute}:${map.second}`;
}

function buildTelemetrySummary(): string {
  return `OPTICS ${state.optics.toUpperCase()} | MOTION ${state.motion.toUpperCase()} | AUDIO ${state.audio.toUpperCase()}${state.gameOpen ? ' | PONG.EXE' : ''}`;
}

function syncGameButtonUi(): void {
  const gameBtn = document.getElementById('btn-game');
  if (gameBtn) {
    gameBtn.dataset.active = String(state.gameOpen);
    gameBtn.setAttribute('aria-pressed', String(state.gameOpen));
  }
}

function syncTelemetryReadouts(): void {
  const statusEl = document.getElementById('telemetry-status');
  if (statusEl) {
    statusEl.textContent = buildTelemetrySummary();
  }
  const wingOpticsEl = document.getElementById('wing-optics-label');
  if (wingOpticsEl) {
    wingOpticsEl.textContent = state.optics.toUpperCase();
  }
}

function syncAudioBarUi(audioState: AudioDeckState): void {
  state.audio = audioState.enabled ? 'on' : 'off';
  const audioBtn = document.getElementById('btn-audio');
  const audioVal = document.getElementById('val-audio');
  if (audioBtn) {
    audioBtn.dataset.active = String(audioState.enabled);
    audioBtn.setAttribute('aria-pressed', String(audioState.enabled));
  }
  if (audioVal) {
    audioVal.textContent = state.audio.toUpperCase();
  }
  syncRootAttributes();
  syncTelemetryReadouts();
  overhangCtrl?.syncAudioUi(audioState);
}

function syncRootAttributes(): void {
  const root = document.documentElement;
  root.dataset.optics = state.optics;
  root.dataset.motion = state.motion;
  root.dataset.audio = state.audio;
}

function syncTabChrome(triggerFlash = false): void {
  const headlineEl = document.getElementById('stage-headline');
  if (headlineEl) {
    headlineEl.textContent = state.consoleOpen
      ? 'CMS PUBLISHING CONSOLE'
      : TAB_HEADLINES[state.activeTab];
  }

  const subtextEl = document.getElementById('stage-subtext');
  if (subtextEl) {
    subtextEl.textContent = state.consoleOpen
      ? 'upload optics, edit hover captions, and commit live dispatches.'
      : TAB_SUBTEXTS[state.activeTab];
  }

  document.querySelectorAll<HTMLButtonElement>('.trap-tab').forEach((btn) => {
    const isActive = !state.consoleOpen && btn.dataset.tab === state.activeTab;
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    btn.classList.remove('tab-lock');
    if (isActive && triggerFlash) {
      void btn.offsetWidth;
      btn.classList.add('tab-lock');
    }
  });

  const consoleBtn = document.getElementById('btn-console-nav');
  if (consoleBtn) {
    consoleBtn.dataset.active = String(state.consoleOpen);
    consoleBtn.setAttribute('aria-pressed', String(state.consoleOpen));
  }
}

function syncApiStatusBanner(status: ClientStatus): void {
  const el = document.getElementById('api-status-banner');
  if (!el) return;
  if (status.offlineBanner) {
    el.hidden = false;
    el.innerHTML = `<span>▪ ${status.offlineBanner}</span><span>FALLBACK SEED DATA</span>`;
  } else {
    el.hidden = true;
    el.innerHTML = '';
  }
}

async function reloadLiveData(): Promise<void> {
  const [entries, updates, optics, albums] = await Promise.all([
    fetchEntries(),
    fetchUpdates(15),
    fetchOptics(),
    fetchAlbums(),
  ]);

  cachedEntries = entries;
  cachedUpdates = updates;
  cachedOptics = optics;
  cachedAlbums = albums;

  const updatesHost = document.getElementById('floating-updates-host');
  if (updatesHost) {
    refreshFloatingUpdatesList(updatesHost, {
      updates: cachedUpdates,
      activeSlug: state.activeArticle?.slug ?? null,
      onOpenArticle: (slug) => {
        void openArticleBySlug(slug);
      },
    });
  }

  const wingItem =
    cachedOptics.find((item) => item.slot === 'right-wing') ?? cachedOptics[0];
  const seamItems = cachedOptics
    .filter((item) => item.slot === 'seam-thumb')
    .slice(0, 3);
  const nextSig = [
    wingItem?.url ?? '',
    wingItem?.caption ?? '',
    wingItem?.location ?? '',
    ...seamItems.map((i) => `${i.url}:${i.caption}:${i.location}`),
  ].join('|');
  if (nextSig !== lastOpticsSig) {
    mountStaticOptics();
  }
}

function getCurrentCanonicalPath(): string {
  if (state.consoleOpen) return '/console';
  if (state.activeArticle) {
    return `/entry/${encodeURIComponent(state.activeArticle.slug)}`;
  }
  if (state.activeTab === 'OPTICS' && state.activeOpticsAlbumKey) {
    return albumKeyToPath(state.activeOpticsAlbumKey);
  }
  return TAB_PATHS[state.activeTab];
}

function pushRoute(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const normalizedCurrent =
    window.location.pathname === '/'
      ? '/'
      : window.location.pathname.replace(/\/+$/, '');
  if (normalizedCurrent === path) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
}

function syncDocumentMeta(): void {
  if (typeof document === 'undefined') return;
  const path = getCurrentCanonicalPath();

  let nextTitle = 'superposer ▪ hollow space';
  let nextDesc = TAB_META_DESCRIPTIONS[state.activeTab];
  let nextRobots = 'index, follow, max-image-preview:large';

  if (state.consoleOpen) {
    nextTitle = 'console ▪ superposer';
    nextDesc = 'Admin publishing console for superposer.';
    nextRobots = 'noindex, nofollow';
  } else if (state.activeArticle) {
    nextTitle = `${state.activeArticle.title} ▪ superposer`;
    nextDesc = state.activeArticle.summary || nextDesc;
  } else if (state.activeTab === 'OPTICS' && state.activeOpticsAlbumKey) {
    const album = buildOpticsAlbums(cachedOptics, cachedAlbums, cachedEntries).find(
      (a) => a.key === state.activeOpticsAlbumKey,
    );
    nextTitle = album ? `${album.title} ▪ optics ▪ superposer` : 'optics ▪ superposer';
    if (album?.subtitle) nextDesc = album.subtitle;
  } else if (state.activeTab !== 'INDEX') {
    nextTitle = `${state.activeTab.toLowerCase()} ▪ superposer`;
  }

  document.title = nextTitle;

  const descEl = document.querySelector<HTMLMetaElement>(
    'meta[name="description"]',
  );
  if (descEl) descEl.content = nextDesc;

  const robotsEl = document.querySelector<HTMLMetaElement>(
    'meta[name="robots"]',
  );
  if (robotsEl) robotsEl.content = nextRobots;

  const canonicalEl = document.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (canonicalEl) canonicalEl.href = `${SITE_ORIGIN}${path}`;

  const ogUrlEl = document.querySelector<HTMLMetaElement>(
    'meta[property="og:url"]',
  );
  if (ogUrlEl) ogUrlEl.content = `${SITE_ORIGIN}${path}`;

  const ogTitleEl = document.querySelector<HTMLMetaElement>(
    'meta[property="og:title"]',
  );
  if (ogTitleEl) ogTitleEl.content = nextTitle;

  const ogDescEl = document.querySelector<HTMLMetaElement>(
    'meta[property="og:description"]',
  );
  if (ogDescEl) ogDescEl.content = nextDesc;
}

function navigateToTab(tab: NavTabId, pushHistory = true): void {
  state.consoleOpen = false;
  state.activeTab = tab;
  state.activeArticle = null;
  if (tab !== 'OPTICS' || pushHistory) {
    state.activeOpticsAlbumKey = null;
  }
  if (pushHistory) {
    pushRoute(TAB_PATHS[tab]);
  }
  syncTabChrome(true);
  syncFloatingUpdates();
  syncDocumentMeta();
  refreshLowerStage();
}

function setConsoleOpen(open: boolean, pushHistory = true): void {
  state.consoleOpen = open;
  state.activeArticle = null;
  if (pushHistory) {
    pushRoute(open ? '/console' : TAB_PATHS[state.activeTab]);
  }
  syncTabChrome(true);
  syncFloatingUpdates();
  syncDocumentMeta();
  refreshLowerStage();
}

function syncFloatingUpdates(): void {
  const host = document.getElementById('floating-updates-host');
  if (host) {
    updateFloatingUpdatesState(host, {
      activeSlug: state.activeArticle?.slug ?? null,
      isOpen: state.logsOpen,
    });
  }

  const logsBtn = document.getElementById('btn-logs');
  if (logsBtn) {
    logsBtn.dataset.active = String(state.logsOpen);
    logsBtn.setAttribute('aria-pressed', String(state.logsOpen));
  }
}

function setLogsOpen(open: boolean): void {
  state.logsOpen = open;
  syncFloatingUpdates();
}

function refreshLowerStage(): void {
  const host = document.getElementById('lower-stage-host');
  if (!host) return;

  if (state.consoleOpen) {
    renderConsoleView(host, {
      opticsFilter: state.optics,
      onExitConsole: () => {
        setConsoleOpen(false);
        void reloadLiveData().then(() => refreshLowerStage());
      },
      onDataMutated: async () => {
        await reloadLiveData();
      },
      onOpenLiveArticle: (slug) => {
        state.consoleOpen = false;
        if (window.location.pathname === '/console') {
          window.history.pushState({ console: false }, '', '/');
        }
        void openArticleBySlug(slug);
      },
      onPlayClickSfx: () => {
        audioDeck?.playSfx('click');
      },
    });
    return;
  }

  renderLowerBody(host, {
    activeTab: state.activeTab,
    writingFilter: state.writingFilter,
    activeArticle: state.activeArticle,
    entries: cachedEntries,
    optics: cachedOptics,
    albums: cachedAlbums,
    opticsFilter: state.optics,
    opticsAlbumKey: state.activeOpticsAlbumKey,
    opticsFilterKind: state.opticsFilterKind,
    telemetryLine: buildTelemetrySummary(),
    onOpenArticle: (slug) => {
      void openArticleBySlug(slug);
    },
    onCloseArticle: () => {
      audioDeck?.playSfx('click');
      state.activeArticle = null;
      pushRoute(TAB_PATHS[state.activeTab]);
      syncFloatingUpdates();
      syncDocumentMeta();
      refreshLowerStage();
    },
    onSelectWritingFilter: (filter) => {
      audioDeck?.playSfx('click');
      state.writingFilter = filter;
      state.activeArticle = null;
      syncFloatingUpdates();
      syncDocumentMeta();
      refreshLowerStage();
    },
    onNavigateTab: (tab) => {
      audioDeck?.playSfx('click');
      navigateToTab(tab);
    },
    onOpenOpticsAlbum: (albumKey) => {
      audioDeck?.playSfx('click');
      state.activeTab = 'OPTICS';
      state.activeOpticsAlbumKey = albumKey;
      pushRoute(albumKeyToPath(albumKey));
      syncTabChrome(false);
      syncFloatingUpdates();
      syncDocumentMeta();
      refreshLowerStage();
    },
    onCloseOpticsAlbum: () => {
      audioDeck?.playSfx('click');
      state.activeOpticsAlbumKey = null;
      pushRoute('/optics');
      syncFloatingUpdates();
      syncDocumentMeta();
      refreshLowerStage();
    },
    onSelectOpticsFilter: (kind) => {
      audioDeck?.playSfx('click');
      state.opticsFilterKind = kind;
      refreshLowerStage();
    },
  });
}

async function openArticleBySlug(slug: string, pushHistory = true): Promise<void> {
  const entry = await fetchEntryBySlug(slug);
  if (!entry) return;
  audioDeck?.playSfx('click');
  state.consoleOpen = false;
  state.activeArticle = entry;
  state.activeTab = entry.bucket === 'projects' ? 'PROJECTS' : 'WRITING';
  if (pushHistory) {
    pushRoute(`/entry/${encodeURIComponent(entry.slug)}`);
  }
  syncTabChrome(false);
  syncFloatingUpdates();
  syncDocumentMeta();
  refreshLowerStage();
}

function renderChassisShell(root: HTMLElement): void {
  const tabsMarkup = NAV_TABS.map(
    (tab) => `
      <div class="trap-tab-cut">
        <button
          type="button"
          class="trap-tab hud-pixel"
          data-tab="${tab}"
          aria-current="${tab === state.activeTab ? 'page' : 'false'}"
        >
          <span class="trap-tab__pip" aria-hidden="true"></span>
          <span>${tab}</span>
        </button>
      </div>
    `,
  ).join('');

  root.innerHTML = `
    <div class="app-viewport void-matrix">
      <div class="chassis-frame" role="application" aria-label="Superposer Archival Console">
        <div class="chassis-core">
          <div class="bezel-crown">
            <div class="bezel-crown__notch-l"></div>
            <div class="bezel-crown__notch-r"></div>
          </div>

          <div class="bezel-trough"></div>

          <div class="bezel-louver-band">
            <div class="bezel-louver-ribs louver-notches"></div>
            <div class="bezel-louver-strip hud-pixel">
              SUPERPOSER ▪ ARCHIVAL CONSOLE REV 2.03
            </div>
            <div class="bezel-louver-cap hud-pixel">
              <span>NODE JKT-07</span>
              <span class="grip-pips" aria-hidden="true"></span>
            </div>
          </div>

          <header class="telemetry-bar">
            <div class="telemetry-left">
              <img
                src="/brand/icon.png"
                alt="Superposer emblem"
                class="brand-icon-bare"
              />
              <span class="status-dot" aria-hidden="true"></span>
              <span class="telemetry-readout hud-pixel">
                SYS ONLINE ▪ WIB <span id="wib-clock">${formatWibTime(new Date())}</span>
              </span>
              <span class="telemetry-sep hud-pixel">|</span>
              <button
                id="btn-game"
                type="button"
                class="mech-switch mech-switch--accent bevel-raised hud-pixel"
                data-active="false"
                aria-pressed="false"
                title="PONG.EXE trigger"
              >
                <span class="mech-switch__val">[GAME]</span>
              </button>
              <span class="telemetry-sep hud-pixel">|</span>
              <button
                id="btn-logs"
                type="button"
                class="mech-switch bevel-raised hud-pixel"
                data-active="${state.logsOpen}"
                aria-pressed="${state.logsOpen}"
                title="Toggle floating UPDATES log panel"
              >
                <span class="mech-switch__val">[LOGS]</span>
              </button>
            </div>

            <div class="telemetry-right">
              <button
                id="btn-optics"
                type="button"
                class="mech-switch bevel-raised hud-pixel"
                data-active="true"
                aria-label="Cycle Bayer 4x4 optics filter"
                title="Cycle 2002 Bayer filter (STEEL / ICE / AMBER / MONO)"
              >
                <span class="mech-switch__label">OPTICS:</span>
                <span class="mech-switch__val" id="val-optics">STEEL</span>
              </button>
              <span class="telemetry-sep hud-pixel">|</span>
              <button
                id="btn-motion"
                type="button"
                class="mech-switch bevel-raised hud-pixel"
                data-active="true"
                aria-pressed="true"
              >
                <span class="mech-switch__label">MOTION:</span>
                <span class="mech-switch__val" id="val-motion">ON</span>
              </button>
              <span class="telemetry-sep hud-pixel">|</span>
              <button
                id="btn-audio"
                type="button"
                class="mech-switch bevel-raised hud-pixel"
                data-active="false"
                aria-pressed="false"
              >
                <span class="mech-switch__label">AUDIO:</span>
                <span class="mech-switch__val" id="val-audio">OFF</span>
              </button>
            </div>
          </header>

          <div class="seam-buffer-h"></div>

          <div class="main-split">
            <section class="left-stage" aria-label="Operational Stage">
              <div class="stage-header-shell">
                <div class="header-diagonal-facet" aria-hidden="true"></div>
                <div class="header-ruler" aria-hidden="true"></div>

                <div class="header-nav-bar">
                  <div class="logo-plate-cut">
                    <div class="logo-plate">
                      <img src="/brand/full.png" alt="SUPERPOSER" />
                    </div>
                  </div>

                  <nav class="trapezoid-nav" aria-label="Primary Navigation">
                    ${tabsMarkup}
                  </nav>
                </div>

                <div class="header-hero">
                  <span class="header-kicker hud-pixel">
                    ▪ BITS | BYTES | BIT OF LIGHTS
                  </span>
                  <h1 class="header-title xp-crisp-display" id="stage-headline">
                    ${TAB_HEADLINES[state.activeTab]}
                  </h1>
                  <p class="header-lead" id="stage-subtext">
                    ${TAB_SUBTEXTS[state.activeTab]}
                  </p>
                </div>
              </div>

              <div class="seam-buffer-h"></div>

              <div class="stage-viewport-wrap metal-dither">
                <div class="seam-strip-zone">
                  <div class="seam-strip-deck">
                    <div class="dotted-rail-h"></div>
                    <div class="seam-thumbs" id="seam-thumbs"></div>
                    <div class="dotted-rail-h"></div>
                  </div>
                </div>

                <div id="api-status-banner" class="api-offline-banner hud-pixel" hidden></div>
                <div id="lower-stage-host" style="display: flex; flex: 1; min-height: 0;"></div>
              </div>
            </section>

            <div class="center-divider" role="separator" aria-orientation="vertical"></div>

            <aside class="right-wing" aria-label="Right Vertical Optic Wing">
              <div class="wing-photo-bay bevel-recessed" id="right-wing-bay"></div>

              <div class="wing-caption-bar steel-plate bevel-machined hud-pixel">
                <span id="wing-caption-text">DUSK WINDOW ▪ JKT</span>
                <span class="wing-caption-bar__muted" id="wing-optics-label">STEEL</span>
              </div>
            </aside>
          </div>

          <footer class="bottom-bezel">
            <div class="bottom-bezel__bar hud-pixel">
              <span>SUPERPOSER ▪ ARCHIVE & SPACES</span>
              <span style="display: inline-flex; align-items: center; gap: 8px;">
                <span>WIB UTC+7 ▪ 1040PX CHASSIS</span>
                <button
                  type="button"
                  id="btn-console-nav"
                  class="mech-switch bevel-raised hud-pixel"
                  style="height: 16px; padding: 0 5px; font-size: 8px;"
                  data-active="${state.consoleOpen}"
                  aria-pressed="${state.consoleOpen}"
                  title="Open /console admin studio (Ctrl+Shift+K)"
                >
                  <span class="mech-switch__val">[CONSOLE]</span>
                </button>
              </span>
            </div>
            <div class="bottom-bezel__notches louver-notches"></div>
          </footer>
        </div>

        <div id="overhang-host"></div>
        <div id="floating-updates-host"></div>
      </div>
    </div>
  `;
}

function mountStaticOptics(): void {
  const wingItem =
    cachedOptics.find((item) => item.slot === 'right-wing') ?? cachedOptics[0];
  const seamItems = cachedOptics
    .filter((item) => item.slot === 'seam-thumb')
    .slice(0, 3);
  lastOpticsSig = [
    wingItem?.url ?? '',
    wingItem?.caption ?? '',
    wingItem?.location ?? '',
    ...seamItems.map((i) => `${i.url}:${i.caption}:${i.location}`),
  ].join('|');

  const wingBay = document.getElementById('right-wing-bay');
  const wingCaptionText = document.getElementById('wing-caption-text');

  if (wingBay && wingItem) {
    wingBay.innerHTML = '';
    wingBay.appendChild(
      createRetroImage({
        src: wingItem.url,
        alt: wingItem.caption,
        width: 264,
        height: 610,
        pixelStep: 0.58,
        coords: wingItem.location || 'LOCK ▪ BAYER 4X4',
        caption: wingItem.caption,
        lightbox: true,
        filter: state.optics,
      }),
    );
    if (wingCaptionText) wingCaptionText.textContent = wingItem.caption;
  }

  const seamContainer = document.getElementById('seam-thumbs');
  if (seamContainer) {
    seamContainer.innerHTML = '';
    seamItems.forEach((item, index) => {
      const frame = document.createElement('div');
      frame.className = 'seam-thumb-frame';
      const retro = createRetroImage({
        src: item.url,
        alt: item.caption,
        width: 120,
        height: 66,
        pixelStep: 0.62,
        className: 'retro-img--thumb',
        label: `0${index + 1}`,
        filter: state.optics,
      });
      frame.addEventListener('mouseenter', () => {
        if (wingCaptionText) wingCaptionText.textContent = item.caption;
      });
      frame.addEventListener('mouseleave', () => {
        if (wingCaptionText && wingItem) {
          wingCaptionText.textContent = wingItem.caption;
        }
      });
      frame.addEventListener('click', () => {
        audioDeck?.playSfx('click');
        navigateToTab('OPTICS');
      });
      frame.appendChild(retro);
      seamContainer.appendChild(frame);
    });
  }
}

function wireControls(): void {
  const clockEl = document.getElementById('wib-clock');

  window.setInterval(() => {
    if (clockEl) {
      clockEl.textContent = formatWibTime(new Date());
    }
  }, 1000);

  document.querySelectorAll<HTMLButtonElement>('.trap-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab as NavTabId | undefined;
      if (!target) return;
      audioDeck?.playSfx('click');
      navigateToTab(target);
    });
  });

  const opticsBtn = document.getElementById('btn-optics');
  const opticsVal = document.getElementById('val-optics');
  opticsBtn?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    const idx = OPTICS_FILTERS.indexOf(state.optics);
    state.optics = OPTICS_FILTERS[(idx + 1) % OPTICS_FILTERS.length];
    if (opticsVal) opticsVal.textContent = state.optics.toUpperCase();
    setGlobalOpticsFilter(state.optics);
    syncRootAttributes();
    syncTelemetryReadouts();
  });

  const motionBtn = document.getElementById('btn-motion');
  const motionVal = document.getElementById('val-motion');
  motionBtn?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    state.motion = state.motion === 'on' ? 'off' : 'on';
    const isOn = state.motion === 'on';
    motionBtn.dataset.active = String(isOn);
    motionBtn.setAttribute('aria-pressed', String(isOn));
    if (motionVal) motionVal.textContent = state.motion.toUpperCase();
    syncRootAttributes();
    syncTelemetryReadouts();
  });

  const audioBtn = document.getElementById('btn-audio');
  audioBtn?.addEventListener('click', () => {
    const nextEnabled = state.audio === 'off';
    audioDeck?.setEnabled(nextEnabled);
  });

  const gameBtn = document.getElementById('btn-game');
  gameBtn?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    state.gameOpen = !state.gameOpen;
    syncGameButtonUi();
    overhangCtrl?.setGameOpen(state.gameOpen);
    syncTelemetryReadouts();
  });

  const logsBtn = document.getElementById('btn-logs');
  logsBtn?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    setLogsOpen(!state.logsOpen);
  });

  const consoleBtn = document.getElementById('btn-console-nav');
  consoleBtn?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    setConsoleOpen(!state.consoleOpen);
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      audioDeck?.playSfx('click');
      setConsoleOpen(!state.consoleOpen);
    }
  });

  window.addEventListener('popstate', () => {
    const parsed = parsePathname(window.location.pathname);
    if (parsed.entrySlug) {
      void openArticleBySlug(parsed.entrySlug, false);
    } else if (parsed.consoleOpen) {
      setConsoleOpen(true, false);
    } else {
      state.activeOpticsAlbumKey = parsed.opticsAlbumKey;
      navigateToTab(parsed.tab, false);
    }
  });
}

async function bootstrap(): Promise<void> {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const initialRoute =
    typeof window !== 'undefined'
      ? parsePathname(window.location.pathname)
      : {
          consoleOpen: false,
          tab: 'INDEX' as NavTabId,
          entrySlug: null,
          opticsAlbumKey: null,
        };
  state.consoleOpen = initialRoute.consoleOpen;
  state.activeTab = initialRoute.tab;
  state.activeOpticsAlbumKey = initialRoute.opticsAlbumKey;

  syncRootAttributes();
  renderChassisShell(appRoot);
  syncApiStatusBanner(getClientStatus());
  onClientStatusChange(syncApiStatusBanner);

  audioDeck = createAudioDeck((audioState) => {
    syncAudioBarUi(audioState);
  });

  const [entries, updates, optics, albums] = await Promise.all([
    fetchEntries(),
    fetchUpdates(15),
    fetchOptics(),
    fetchAlbums(),
  ]);

  cachedEntries = entries;
  cachedUpdates = updates;
  cachedOptics = optics;
  cachedAlbums = albums;

  const updatesHost = document.getElementById('floating-updates-host');
  if (updatesHost) {
    renderFloatingUpdates(updatesHost, {
      updates: cachedUpdates,
      activeSlug: state.activeArticle?.slug ?? null,
      isOpen: state.logsOpen,
      onOpenArticle: (slug) => {
        void openArticleBySlug(slug);
      },
      onToggleOpen: (open) => {
        audioDeck?.playSfx('click');
        setLogsOpen(open);
      },
    });
  }

  const overhangHost = document.getElementById('overhang-host');
  if (overhangHost && audioDeck) {
    const featuredMisc = cachedEntries.filter((e) => e.overhang_feature === 1);
    overhangCtrl = mountOverhangModule(overhangHost, {
      featuredMisc:
        featuredMisc.length > 0
          ? featuredMisc
          : cachedEntries.filter((e) => e.tag === 'MISC'),
      audioDeck,
      onOpenArticle: (slug) => {
        void openArticleBySlug(slug);
      },
      onGameToggle: (open) => {
        state.gameOpen = open;
        syncGameButtonUi();
        syncTelemetryReadouts();
      },
    });
  }

  mountStaticOptics();
  wireControls();

  if (initialRoute.entrySlug) {
    await openArticleBySlug(initialRoute.entrySlug, false);
  } else {
    syncTabChrome(false);
    syncFloatingUpdates();
    syncDocumentMeta();
    refreshLowerStage();
  }
  runBootWipe();
}

void bootstrap();
