import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';

import './styles/tokens.css';
import './styles/textures.css';
import './styles/chassis.css';
import './styles/views.css';
import './styles/motion.css';
import './styles/deck.css';
import './styles/welcome.css';
import './styles/ps2-boot.css';
import './styles/console.css';

import {
  fetchAlbums,
  fetchEntries,
  fetchEntryBySlug,
  fetchGuestbook,
  fetchOptics,
  fetchUpdates,
  fetchVisits,
  getClientStatus,
  onClientStatusChange,
  postGuestbookEntry,
  probeHealth,
  recordVisitHit,
  type AlbumItem,
  type ClientStatus,
  type Entry,
  type GuestbookItem,
  type OpticItem,
  type UpdateItem,
} from './api/client';
import { createAmbientHud, type AmbientHud } from './engine/ambient-hud';
import {
  createAudioDeck,
  type AudioDeck,
  type AudioDeckState,
} from './engine/audio-deck';
import { runBootWipe } from './engine/boot-wipe';
import {
  OPTICS_FILTERS,
  setGlobalOpticsFilter,
  type OpticsFilter,
} from './engine/retro-image';
import {
  scrambleText,
  showMemcardToast,
  triggerFrameTear,
  triggerShutterScan,
  triggerViewportScan,
} from './engine/y2k-fx';
import {
  mountArcadeModal,
  type ArcadeModalController,
} from './views/arcade-modal';
import {
  mountAudioPopup,
  type AudioPopupController,
} from './views/audio-popup';
import { renderConsoleView } from './views/console';
import {
  CONSOLE_THEMES,
  mountDeckDrawer,
  type ConsoleTheme,
  type DeckController,
  type GlitchLevel,
} from './views/deck';
import {
  buildOpticsAlbums,
  getPortalMenuItems,
  renderStageView,
  type HomeMenuMode,
  type NavTabId,
  type OpticsFilterKind,
  type PortalCounts,
  type WritingFilter,
} from './views/render-views';
import {
  isPs2BootOpen,
  openPs2BootScreen,
  shouldShowPs2Boot,
} from './views/ps2-boot';
import {
  isWelcomeOpen,
  markWelcomeSeen,
  openWelcomeWizard,
  type WelcomePathChoice,
} from './views/welcome';

const THEME_STORAGE_KEY = 'superposer_memcard_theme';
const GLITCH_STORAGE_KEY = 'superposer_glitch_mode';
const VISIT_SESSION_KEY = 'superposer_visit_counted';

interface ConsoleState {
  theme: ConsoleTheme;
  glitch: GlitchLevel;
  optics: OpticsFilter;
  motion: 'on' | 'off';
  audio: 'off' | 'on';
  consoleOpen: boolean;
  activeTab: NavTabId;
  homeMenuMode: HomeMenuMode;
  writingFilter: WritingFilter;
  opticsFilterKind: OpticsFilterKind;
  activeOpticsAlbumKey: string | null;
  activeArticle: Entry | null;
  portraitIndex: number;
  selectedMenuIndex: number;
  visits: number | null;
}

const WORK_TABS: readonly Exclude<NavTabId, 'INDEX'>[] = ['PROJECTS', 'ABOUT'];
const PERSONAL_TABS: readonly Exclude<NavTabId, 'INDEX'>[] = [
  'WRITING',
  'OPTICS',
  'GUESTBOOK',
];

function getNavModeForTab(tab: NavTabId): 'work' | 'personal' {
  return tab === 'PROJECTS' || tab === 'ABOUT' ? 'work' : 'personal';
}

const SITE_ORIGIN = 'https://superposer.space';

const TAB_PATHS: Record<NavTabId, string> = {
  INDEX: '/',
  PROJECTS: '/projects',
  WRITING: '/writing',
  OPTICS: '/optics',
  ABOUT: '/about',
  GUESTBOOK: '/guestbook',
};

const TAB_META_DESCRIPTIONS: Record<NavTabId, string> = {
  INDEX:
    "superposer (superposer.space) — Ravif's digital house: dark glitchcore console, backend systems, essays, photography, and guestbook.",
  PROJECTS:
    'Backend systems, networking tools, Linux internals, and resilient self-hosted engineering logs by superposer.',
  WRITING:
    'Essays, technical notes, music thoughts, and casual dispatches archived on superposer.',
  OPTICS:
    'Street and architectural photography rendered through Bayer 4x4 glitchcore optics on superposer.',
  ABOUT:
    'Ravif (superposer) — backend & systems engineer into Linux, networking, self-hosted infra, essays, and lofi guitar sketches.',
  GUESTBOOK:
    'Leave a short transmission or sign the archival guestbook on superposer.space.',
};

function readStoredTheme(): ConsoleTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (
      raw === 'eclipse' ||
      raw === 'steel' ||
      raw === 'rust' ||
      raw === 'noir'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage read failure
  }
  return 'eclipse';
}

function readStoredGlitch(): GlitchLevel {
  try {
    const raw = window.localStorage.getItem(GLITCH_STORAGE_KEY);
    if (raw === 'std' || raw === 'max') return raw;
  } catch {
    // Ignore storage read failure
  }
  return 'std';
}

interface ParsedRoute {
  consoleOpen: boolean;
  tab: NavTabId;
  entrySlug: string | null;
  opticsAlbumKey: string | null;
}

function parsePathname(pathname: string): ParsedRoute {
  const trimmed = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (trimmed === '/console') {
    return {
      consoleOpen: true,
      tab: 'INDEX',
      entrySlug: null,
      opticsAlbumKey: null,
    };
  }
  if (trimmed === '/projects') {
    return {
      consoleOpen: false,
      tab: 'PROJECTS',
      entrySlug: null,
      opticsAlbumKey: null,
    };
  }
  if (trimmed === '/writing') {
    return {
      consoleOpen: false,
      tab: 'WRITING',
      entrySlug: null,
      opticsAlbumKey: null,
    };
  }
  if (trimmed === '/optics') {
    return {
      consoleOpen: false,
      tab: 'OPTICS',
      entrySlug: null,
      opticsAlbumKey: null,
    };
  }
  if (trimmed === '/about') {
    return {
      consoleOpen: false,
      tab: 'ABOUT',
      entrySlug: null,
      opticsAlbumKey: null,
    };
  }
  if (trimmed === '/guestbook') {
    return {
      consoleOpen: false,
      tab: 'GUESTBOOK',
      entrySlug: null,
      opticsAlbumKey: null,
    };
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
      return {
        consoleOpen: false,
        tab: 'WRITING',
        entrySlug: slug,
        opticsAlbumKey: null,
      };
    }
  }
  return {
    consoleOpen: false,
    tab: 'INDEX',
    entrySlug: null,
    opticsAlbumKey: null,
  };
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

const state: ConsoleState = {
  theme: typeof window !== 'undefined' ? readStoredTheme() : 'eclipse',
  glitch: typeof window !== 'undefined' ? readStoredGlitch() : 'std',
  optics: 'glitch',
  motion: 'on',
  audio: 'off',
  consoleOpen:
    typeof window !== 'undefined'
      ? window.location.pathname === '/console'
      : false,
  activeTab: 'INDEX',
  homeMenuMode: 'root',
  writingFilter: 'ALL',
  opticsFilterKind: 'ALL',
  activeOpticsAlbumKey: null,
  activeArticle: null,
  portraitIndex: 0,
  selectedMenuIndex: 0,
  visits: null,
};

let cachedEntries: Entry[] = [];
let cachedUpdates: UpdateItem[] = [];
let cachedOptics: OpticItem[] = [];
let cachedAlbums: AlbumItem[] = [];
let cachedGuestbook: GuestbookItem[] = [];
let audioDeck: AudioDeck | null = null;
let deckCtrl: DeckController | null = null;
let audioPopupCtrl: AudioPopupController | null = null;
let arcadeCtrl: ArcadeModalController | null = null;
let ambientHud: AmbientHud | null = null;

function getCurrentPortalCounts(): PortalCounts {
  return {
    projects: cachedEntries.filter((e) => e.bucket === 'projects').length,
    writing: cachedEntries.filter((e) => e.bucket === 'writing').length,
    techWriting: cachedEntries.filter(
      (e) => e.bucket === 'writing' && e.tag.toUpperCase() === 'TECH',
    ).length,
    optics: cachedOptics.filter((o) => o.slot !== 'portrait').length,
    guestbook: cachedGuestbook.length,
  };
}

function formatWibClock(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.hour}:${map.minute}`;
}

function renderOdometerDigits(count: number | null): string {
  const str =
    count === null ? '------' : String(Math.max(0, count)).padStart(6, '0').slice(-6);
  return str
    .split('')
    .map((ch) => `<span class="odometer__digit hud-pixel">${ch}</span>`)
    .join('');
}

function syncOdometer(): void {
  const el = document.getElementById('visits-odometer-digits');
  if (el) {
    el.innerHTML = renderOdometerDigits(state.visits);
  }
}

function syncRootAttributes(): void {
  const root = document.documentElement;
  root.dataset.theme = state.theme;
  root.dataset.glitch = state.glitch;
  root.dataset.optics = state.optics;
  root.dataset.motion = state.motion;
  root.dataset.audio = state.audio;
}

function syncAudioUi(audioState: AudioDeckState): void {
  state.audio = audioState.enabled ? 'on' : 'off';
  const liveVal = String(audioState.playing);

  document.querySelectorAll<HTMLElement>('.eq-bars').forEach((el) => {
    el.dataset.live = liveVal;
  });

  const footerAudioLabel = document.getElementById('footer-audio-label');
  if (footerAudioLabel) {
    footerAudioLabel.textContent = audioState.playing
      ? `AUDIO LIVE ▪ ${audioState.trackTitle}`
      : 'AUDIO OFF';
  }

  syncRootAttributes();
  audioPopupCtrl?.syncAudioUi(audioState);
}

function syncApiStatusBanner(status: ClientStatus): void {
  const el = document.getElementById('api-status-banner');
  if (!el) return;
  if (status.offlineBanner) {
    el.hidden = false;
    el.innerHTML = `<span>▪ ${status.offlineBanner}</span><span>LOCAL SEED VIEW</span>`;
  } else {
    el.hidden = true;
    el.innerHTML = '';
  }
}

function syncStageWidth(): void {
  const stage = document.getElementById('stage-host');
  if (!stage) return;
  stage.classList.remove(
    'stage-inner--home',
    'stage-inner--read',
    'stage-inner--optics',
    'stage-inner--console',
  );
  if (state.consoleOpen) {
    stage.classList.add('stage-inner--console');
  } else if (state.activeArticle) {
    stage.classList.add('stage-inner--read');
  } else if (state.activeTab === 'INDEX') {
    stage.classList.add('stage-inner--home');
  } else if (
    state.activeTab === 'OPTICS' ||
    state.activeTab === 'ABOUT' ||
    state.activeTab === 'WRITING' ||
    state.activeTab === 'PROJECTS'
  ) {
    stage.classList.add('stage-inner--optics');
  } else {
    stage.classList.add('stage-inner--read');
  }
}

function syncNavChrome(triggerFlash = false): void {
  const showSubnav = !state.consoleOpen && state.activeTab !== 'INDEX';
  const activeMode = getNavModeForTab(state.activeTab);

  const vp = document.getElementById('console-viewport');
  if (vp) {
    vp.dataset.page = state.consoleOpen
      ? 'console'
      : state.activeTab.toLowerCase();
  }

  const topbarNav = document.getElementById('topbar-nav');
  if (topbarNav) {
    topbarNav.dataset.visible = String(showSubnav);
  }

  const mobileSubnav = document.getElementById('mobile-subnav');
  if (mobileSubnav) {
    mobileSubnav.hidden = !showSubnav;
  }

  document
    .querySelectorAll<HTMLButtonElement>('[data-nav-mode]')
    .forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.navMode === activeMode));
    });

  document
    .querySelectorAll<HTMLElement>('[data-nav-group]')
    .forEach((group) => {
      group.hidden = group.dataset.navGroup !== activeMode;
    });

  document
    .querySelectorAll<HTMLButtonElement>('[data-nav-tab]')
    .forEach((btn) => {
      const isActive =
        !state.consoleOpen && btn.dataset.navTab === state.activeTab;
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

  syncStageWidth();
}

function syncHomeMenuSelection(playHoverFx = false): void {
  const items = getPortalMenuItems(state.homeMenuMode, getCurrentPortalCounts());
  const safeIdx = Math.min(
    Math.max(0, state.selectedMenuIndex),
    Math.max(0, items.length - 1),
  );
  state.selectedMenuIndex = safeIdx;

  document
    .querySelectorAll<HTMLButtonElement>('.ps2-menu-item')
    .forEach((btn) => {
      const idx = Number(btn.dataset.menuIndex);
      btn.dataset.selected = String(idx === safeIdx);
    });

  const activeItem = items[safeIdx] ?? items[0];
  const tagEl = document.getElementById('ps2-readout-tag');
  const descEl = document.getElementById('ps2-readout-desc');
  if (tagEl && activeItem) {
    scrambleText(tagEl, `► SELECT [${activeItem.num} ${activeItem.title}]`, 135);
  }
  if (descEl && activeItem) {
    descEl.textContent = activeItem.desc;
  }

  const bayLabelEl = document.getElementById('portrait-bay-label');
  if (bayLabelEl && activeItem) {
    bayLabelEl.textContent = activeItem.targetLabel
      ? `▪ ${activeItem.targetLabel}`
      : bayLabelEl.dataset.default || '▪ OPTIC BAY';
  }

  if (playHoverFx) {
    audioDeck?.playSfx('hover');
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
    const album = buildOpticsAlbums(
      cachedOptics,
      cachedAlbums,
      cachedEntries,
    ).find((a) => a.key === state.activeOpticsAlbumKey);
    nextTitle = album
      ? `${album.title} ▪ optics ▪ superposer`
      : 'optics ▪ superposer';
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

async function reloadLiveData(): Promise<void> {
  const [entries, updates, optics, albums, guestbook] = await Promise.all([
    fetchEntries(),
    fetchUpdates(15),
    fetchOptics(),
    fetchAlbums(),
    fetchGuestbook(50),
  ]);

  cachedEntries = entries;
  cachedUpdates = updates;
  cachedOptics = optics;
  cachedAlbums = albums;
  cachedGuestbook = guestbook;

  deckCtrl?.updateUpdatesList(cachedUpdates, state.activeArticle?.slug ?? null);
}

function setTheme(next: ConsoleTheme): void {
  state.theme = next;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage write errors
  }
  syncRootAttributes();
  deckCtrl?.syncThemeUi(next);
  audioDeck?.setReactiveContext({ glitch: state.glitch, theme: state.theme });
  ambientHud?.syncMotion();
  const vp = document.getElementById('console-viewport');
  triggerFrameTear(vp);
  ambientHud?.triggerPulse();
  const meta = CONSOLE_THEMES.find((t) => t.id === next);
  showMemcardToast(`MEMCARD SAVED ▪ ${meta ? meta.label : next.toUpperCase()}`);
}

function toggleGlitchMode(): void {
  state.glitch = state.glitch === 'std' ? 'max' : 'std';
  try {
    window.localStorage.setItem(GLITCH_STORAGE_KEY, state.glitch);
  } catch {
    // Ignore storage write errors
  }
  const footerGlitchBtn = document.getElementById('btn-footer-glitch');
  if (footerGlitchBtn) {
    footerGlitchBtn.dataset.glitch = state.glitch;
    footerGlitchBtn.textContent = `[GLITCH: ${state.glitch.toUpperCase()}]`;
  }
  if (state.glitch === 'max' && state.optics !== 'glitch') {
    state.optics = 'glitch';
    setGlobalOpticsFilter('glitch');
    deckCtrl?.syncOpticsUi('glitch');
    const homeLabel = document.querySelector('.portrait-lens-row__label');
    if (homeLabel) homeLabel.textContent = 'LENS: GLITCH';
  }
  syncRootAttributes();
  deckCtrl?.syncGlitchUi(state.glitch);
  audioDeck?.setReactiveContext({ glitch: state.glitch, theme: state.theme });
  ambientHud?.syncMotion();
  const vp = document.getElementById('console-viewport');
  triggerFrameTear(vp);
  triggerViewportScan(vp);
  ambientHud?.triggerPulse();
  showMemcardToast(
    state.glitch === 'max'
      ? 'GLITCH OVERDRIVE ▪ MAX'
      : 'GLITCH LEVEL ▪ STD',
  );
}

function setOpticsFilter(next: OpticsFilter): void {
  state.optics = next;
  setGlobalOpticsFilter(next);
  syncRootAttributes();
  deckCtrl?.syncOpticsUi(next);

  const homeLabel = document.querySelector('.portrait-lens-row__label');
  if (homeLabel) {
    homeLabel.textContent = `LENS: ${next.toUpperCase()}`;
  }

  if (state.activeTab === 'OPTICS' || state.activeTab === 'ABOUT' || state.consoleOpen) {
    refreshStage();
  } else if (state.activeTab === 'INDEX') {
    ambientHud?.triggerPulse();
    triggerShutterScan(
      document.querySelector<HTMLElement>('.portal-portrait-viewport'),
    );
  }
}

function cycleOpticsFilter(): void {
  const idx = OPTICS_FILTERS.indexOf(state.optics);
  setOpticsFilter(OPTICS_FILTERS[(idx + 1) % OPTICS_FILTERS.length]);
}

function toggleMotion(): void {
  state.motion = state.motion === 'on' ? 'off' : 'on';
  syncRootAttributes();
  deckCtrl?.syncMotionUi(state.motion);
  ambientHud?.syncMotion();
}

function triggerStageTransitionFx(): void {
  const vp = document.getElementById('console-viewport');
  triggerFrameTear(vp);
  triggerViewportScan(vp);
  ambientHud?.triggerPulse();
  const bannerTitle = document.querySelector<HTMLElement>('.page-banner__title');
  if (bannerTitle && bannerTitle.textContent) {
    scrambleText(bannerTitle, bannerTitle.textContent.trim(), 150);
  }
}

function navigateToTab(
  tab: NavTabId,
  pushHistory = true,
  writingFilter?: string,
): void {
  state.consoleOpen = false;
  state.activeTab = tab;
  state.activeArticle = null;
  if (tab === 'INDEX') {
    state.homeMenuMode = 'root';
    state.selectedMenuIndex = 0;
  }
  if (writingFilter) {
    state.writingFilter = writingFilter;
  }
  if (tab !== 'OPTICS' || pushHistory) {
    state.activeOpticsAlbumKey = null;
  }
  if (pushHistory) {
    pushRoute(TAB_PATHS[tab]);
  }
  deckCtrl?.updateUpdatesList(cachedUpdates, null);
  syncNavChrome(true);
  syncDocumentMeta();
  refreshStage();
  triggerStageTransitionFx();
  window.scrollTo({ top: 0 });
}

function setHomeMenuMode(mode: HomeMenuMode): void {
  audioDeck?.playSfx('click');
  state.homeMenuMode = mode;
  state.selectedMenuIndex = 0;
  refreshStage();
  const vp = document.getElementById('console-viewport');
  triggerFrameTear(vp);
  ambientHud?.triggerPulse();
}

function launchPs2Boot(): void {
  if (!audioDeck) return;
  deckCtrl?.close();
  arcadeCtrl?.close();
  audioPopupCtrl?.close();
  openPs2BootScreen({
    audioDeck,
    onSelectPath: (choice, keepSound) => {
      markWelcomeSeen();
      handleWelcomeChoice(choice, keepSound);
    },
    onSkipSilent: () => {
      markWelcomeSeen();
    },
  });
}

function handleWelcomeChoice(choice: WelcomePathChoice, withSound: boolean): void {
  if (withSound) {
    audioDeck?.setEnabled(true);
  } else {
    audioDeck?.playSfx('click');
  }
  if (choice === 'work') {
    navigateToTab('PROJECTS');
  } else if (choice === 'personal') {
    state.activeTab = 'INDEX';
    state.homeMenuMode = 'personal';
    state.selectedMenuIndex = 0;
    syncNavChrome(false);
    syncDocumentMeta();
    refreshStage();
    triggerStageTransitionFx();
  }
}

function setConsoleOpen(open: boolean, pushHistory = true): void {
  state.consoleOpen = open;
  state.activeArticle = null;
  if (pushHistory) {
    pushRoute(open ? '/console' : TAB_PATHS[state.activeTab]);
  }
  deckCtrl?.close();
  deckCtrl?.updateUpdatesList(cachedUpdates, null);
  syncNavChrome(true);
  syncDocumentMeta();
  refreshStage();
  triggerStageTransitionFx();
  window.scrollTo({ top: 0 });
}

async function openArticleBySlug(
  slug: string,
  pushHistory = true,
): Promise<void> {
  const entry = await fetchEntryBySlug(slug);
  if (!entry) return;
  audioDeck?.playSfx('click');
  state.consoleOpen = false;
  state.activeArticle = entry;
  state.activeTab = entry.bucket === 'projects' ? 'PROJECTS' : 'WRITING';
  if (pushHistory) {
    pushRoute(`/entry/${encodeURIComponent(entry.slug)}`);
  }
  deckCtrl?.updateUpdatesList(cachedUpdates, entry.slug);
  syncNavChrome(false);
  syncDocumentMeta();
  refreshStage();
  triggerStageTransitionFx();
  window.scrollTo({ top: 0 });
}

function refreshStage(): void {
  const host = document.getElementById('stage-host');
  if (!host) return;

  if (state.consoleOpen) {
    renderConsoleView(host, {
      opticsFilter: state.optics,
      onExitConsole: () => {
        setConsoleOpen(false);
        void reloadLiveData().then(() => refreshStage());
      },
      onDataMutated: async () => {
        await reloadLiveData();
      },
      onOpenLiveArticle: (slug) => {
        state.consoleOpen = false;
        if (window.location.pathname === '/console') {
          window.history.pushState(null, '', '/');
        }
        void openArticleBySlug(slug);
      },
      onPlayClickSfx: () => {
        audioDeck?.playSfx('click');
      },
    });
    return;
  }

  renderStageView(host, {
    activeTab: state.activeTab,
    homeMenuMode: state.homeMenuMode,
    writingFilter: state.writingFilter,
    activeArticle: state.activeArticle,
    entries: cachedEntries,
    optics: cachedOptics,
    albums: cachedAlbums,
    guestbook: cachedGuestbook,
    opticsFilter: state.optics,
    opticsAlbumKey: state.activeOpticsAlbumKey,
    opticsFilterKind: state.opticsFilterKind,
    portraitIndex: state.portraitIndex,
    selectedMenuIndex: state.selectedMenuIndex,
    onSelectPortraitIndex: (nextIndex) => {
      audioDeck?.playSfx('click');
      state.portraitIndex = nextIndex;
      refreshStage();
      ambientHud?.triggerPulse();
      triggerShutterScan(
        document.querySelector<HTMLElement>('.portal-portrait-viewport'),
      );
    },
    onCycleOpticsFilter: () => {
      audioDeck?.playSfx('click');
      cycleOpticsFilter();
    },
    onSelectMenuIndex: (index) => {
      const changed = state.selectedMenuIndex !== index;
      state.selectedMenuIndex = index;
      syncHomeMenuSelection(changed);
    },
    onSetHomeMenuMode: (mode) => {
      setHomeMenuMode(mode);
    },
    onOpenArcade: () => {
      audioDeck?.playSfx('click');
      arcadeCtrl?.open();
    },
    onPlayClickSfx: () => {
      audioDeck?.playSfx('click');
    },
    onCopyEmail: () => {
      audioDeck?.playSfx('click');
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText('ravifgayuhwicaksono@gmail.com');
      }
      showMemcardToast('EMAIL COPIED ▪ OK');
    },
    onCopyLink: (path) => {
      audioDeck?.playSfx('click');
      const fullUrl = `${window.location.origin}${path}`;
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(fullUrl);
      }
      showMemcardToast('LINK COPIED ▪ OK');
    },
    onOpenArticle: (slug) => {
      void openArticleBySlug(slug);
    },
    onCloseArticle: () => {
      audioDeck?.playSfx('click');
      state.activeArticle = null;
      pushRoute(TAB_PATHS[state.activeTab]);
      deckCtrl?.updateUpdatesList(cachedUpdates, null);
      syncNavChrome(false);
      syncDocumentMeta();
      refreshStage();
    },
    onSelectWritingFilter: (filter) => {
      audioDeck?.playSfx('click');
      state.writingFilter = filter;
      state.activeArticle = null;
      syncDocumentMeta();
      refreshStage();
    },
    onNavigateTab: (tab, writingFilter) => {
      audioDeck?.playSfx('click');
      navigateToTab(tab, true, writingFilter);
    },
    onOpenOpticsAlbum: (albumKey) => {
      audioDeck?.playSfx('click');
      state.activeTab = 'OPTICS';
      state.activeOpticsAlbumKey = albumKey;
      pushRoute(albumKeyToPath(albumKey));
      syncNavChrome(false);
      syncDocumentMeta();
      refreshStage();
      triggerStageTransitionFx();
      window.scrollTo({ top: 0 });
    },
    onCloseOpticsAlbum: () => {
      audioDeck?.playSfx('click');
      state.activeOpticsAlbumKey = null;
      pushRoute('/optics');
      syncDocumentMeta();
      refreshStage();
      triggerStageTransitionFx();
    },
    onSelectOpticsFilter: (kind) => {
      audioDeck?.playSfx('click');
      state.opticsFilterKind = kind;
      refreshStage();
    },
    onSubmitGuestbook: async (input) => {
      audioDeck?.playSfx('click');
      const created = await postGuestbookEntry(input);
      cachedGuestbook = [created, ...cachedGuestbook];
      refreshStage();
      triggerStageTransitionFx();
      showMemcardToast('TRANSMISSION LOGGED ▪ OK');
    },
  });
}

function renderEqBars(): string {
  return `<span class="eq-bars" data-live="false" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></span>`;
}

function renderShell(root: HTMLElement): void {
  const renderDesktopGroup = (tabs: readonly Exclude<NavTabId, 'INDEX'>[]) =>
    tabs
      .map(
        (tab) => `
      <button
        type="button"
        class="nav-tab hud-pixel"
        data-nav-tab="${tab}"
        aria-current="false"
      >
        ${tab}
      </button>
    `,
      )
      .join('');

  const renderMobileGroup = (tabs: readonly Exclude<NavTabId, 'INDEX'>[]) =>
    tabs
      .map(
        (tab) => `
      <button
        type="button"
        class="mobile-subnav__btn hud-pixel"
        data-nav-tab="${tab}"
        aria-current="false"
      >
        ${tab}
      </button>
    `,
      )
      .join('');

  root.innerHTML = `
    <div class="app-shell void-matrix">
      <div class="console-chassis">
        <div class="chassis-ear chassis-ear--l hud-pixel" aria-hidden="true">»</div>
        <div class="chassis-ear chassis-ear--r hud-pixel" aria-hidden="true">«</div>

        <div class="console-core">
          <div class="bezel-top">
            <div class="bezel-top__louvers louver-notches" aria-hidden="true"></div>
            <div class="bezel-top__nameplate hud-pixel">
              <span>: SUPERPOSER<span class="bezel-top__nameplate-full"> ▪ HOLLOW SPACE</span> :</span>
            </div>
            <div class="bezel-top__status hud-pixel">
              <span class="status-pip" aria-hidden="true"></span>
              <span>WIB <span id="wib-clock">${formatWibClock(new Date())}</span></span>
              <span class="grip-pips" aria-hidden="true"></span>
            </div>
          </div>

          <div class="seam-buffer-h" aria-hidden="true"></div>

          <header class="console-deck-bar">
            <button
              type="button"
              class="brand-home-btn"
              id="btn-brand-home"
              aria-label="Kembali ke Home superposer"
              title="Home"
            >
              <span class="brand-home-btn__plate">
                <img class="brand-logo-icon" src="/brand/icon.png" alt="SUPERPOSER" />
                <img class="brand-logo-full" src="/brand/full.png" alt="SUPERPOSER" />
              </span>
            </button>

            <div class="deck-rail-cut">
              <nav
                class="topbar-nav"
                id="topbar-nav"
                data-visible="false"
                aria-label="Primary Navigation"
              >
                <div class="mode-switcher" role="group" aria-label="Console Mode">
                  <button type="button" class="mode-switch-btn hud-pixel" data-nav-mode="work" aria-pressed="true">WORK</button>
                  <button type="button" class="mode-switch-btn hud-pixel" data-nav-mode="personal" aria-pressed="false">PERSONAL</button>
                </div>
                <span class="topbar-nav__sep" aria-hidden="true"></span>
                <div class="topbar-nav__group" data-nav-group="work">
                  ${renderDesktopGroup(WORK_TABS)}
                </div>
                <div class="topbar-nav__group" data-nav-group="personal" hidden>
                  ${renderDesktopGroup(PERSONAL_TABS)}
                </div>
              </nav>

              <div class="topbar-actions">
                <button
                  type="button"
                  class="topbar-btn bevel-raised hud-pixel"
                  id="btn-guide"
                  aria-label="Open quick guide"
                  title="Buka panduan WELCOME.EXE"
                >
                  [?]
                </button>
                <button
                  type="button"
                  class="topbar-btn bevel-raised hud-pixel"
                  id="btn-arcade"
                  data-active="false"
                  aria-expanded="false"
                  title="Mainkan STATIC_SNAKE.EXE & PONG.EXE"
                >
                  [ARCADE]
                </button>
                <button
                  type="button"
                  class="topbar-btn bevel-raised hud-pixel"
                  id="btn-deck"
                  data-active="false"
                  aria-expanded="false"
                  title="Buka panel DISPLAY, THEMES & UPDATES"
                >
                  <span>[DECK]</span>
                </button>
              </div>
            </div>
          </header>

          <nav
            class="mobile-subnav"
            id="mobile-subnav"
            hidden
            aria-label="Mobile Navigation"
          >
            <div class="mobile-subnav__tier1">
              <button
                type="button"
                class="mobile-subnav__btn mobile-subnav__home hud-pixel"
                data-nav-tab="INDEX"
              >
                « HOME
              </button>
              <div class="mobile-mode-switch" role="group" aria-label="Console Mode">
                <button type="button" class="mobile-mode-btn hud-pixel" data-nav-mode="work" aria-pressed="true">WORK</button>
                <button type="button" class="mobile-mode-btn hud-pixel" data-nav-mode="personal" aria-pressed="false">PERSONAL</button>
              </div>
            </div>
            <div class="mobile-subnav__tier2">
              <div class="mobile-subnav__group mobile-subnav__group--2" data-nav-group="work">
                ${renderMobileGroup(WORK_TABS)}
              </div>
              <div class="mobile-subnav__group mobile-subnav__group--3" data-nav-group="personal" hidden>
                ${renderMobileGroup(PERSONAL_TABS)}
              </div>
            </div>
          </nav>

          <div id="api-status-banner" class="api-offline-banner hud-pixel" hidden></div>

          <div class="console-viewport stage-atmosphere bevel-recessed" id="console-viewport" data-page="index">
            <div class="viewport-crt-beam" aria-hidden="true"></div>
            <div class="viewport-scan-sweep" aria-hidden="true"></div>
            <span class="viewport-mark viewport-mark--tl" aria-hidden="true">+</span>
            <span class="viewport-mark viewport-mark--tr" aria-hidden="true">+</span>
            <span class="viewport-mark viewport-mark--bl" aria-hidden="true">+</span>
            <span class="viewport-mark viewport-mark--br" aria-hidden="true">+</span>
            <div class="viewport-coords hud-pixel" id="viewport-coords" aria-hidden="true">SYS NOMINAL ▪ GLITCHCORE</div>
            <div id="stage-host" class="stage-inner stage-inner--home"></div>
          </div>

          <footer class="bezel-bottom">
            <button
              type="button"
              class="footer-audio-btn hud-pixel"
              id="btn-footer-audio"
              title="Buka popup AUDIO_DECK.EXE"
            >
              ${renderEqBars()}
              <span id="footer-audio-label">AUDIO OFF</span>
              <span class="footer-audio-hint">▪ AUDIO POPUP</span>
            </button>

            <div class="odometer hud-pixel" title="Total visits recorded in SQLite">
              <span>VISITS</span>
              <span class="odometer__digits" id="visits-odometer-digits">
                ${renderOdometerDigits(state.visits)}
              </span>
            </div>

            <button
              type="button"
              id="btn-footer-glitch"
              class="bezel-bottom__glitch hud-pixel"
              data-glitch="${state.glitch}"
              title="Toggle Glitch Overdrive (STD / MAX)"
            >
              [GLITCH: ${state.glitch.toUpperCase()}]
            </button>

            <button
              type="button"
              id="btn-console-nav"
              class="bezel-bottom__console hud-pixel"
              data-active="${state.consoleOpen}"
              aria-pressed="${state.consoleOpen}"
              title="Open /console admin studio (Ctrl+Shift+K)"
            >
              [CONSOLE]
            </button>
            <div class="bezel-bottom__louvers louver-notches" aria-hidden="true"></div>
          </footer>
        </div>
      </div>

      <div id="deck-host"></div>
      <div id="audio-popup-host"></div>
      <div id="arcade-host"></div>
    </div>
  `;
}

function wireControls(): void {
  const clockEl = document.getElementById('wib-clock');
  window.setInterval(() => {
    if (clockEl) {
      clockEl.textContent = formatWibClock(new Date());
    }
  }, 15000);

  document.getElementById('btn-brand-home')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    navigateToTab('INDEX');
  });

  document
    .querySelectorAll<HTMLButtonElement>('[data-nav-tab]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.navTab as NavTabId | undefined;
        if (!target) return;
        audioDeck?.playSfx('click');
        navigateToTab(target);
      });
    });

  document
    .querySelectorAll<HTMLButtonElement>('[data-nav-mode]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.navMode as 'work' | 'personal' | undefined;
        if (!mode) return;
        audioDeck?.playSfx('click');
        if (mode === 'work' && getNavModeForTab(state.activeTab) !== 'work') {
          navigateToTab('PROJECTS');
        } else if (
          mode === 'personal' &&
          getNavModeForTab(state.activeTab) !== 'personal'
        ) {
          navigateToTab('WRITING');
        }
      });
    });

  document.getElementById('btn-guide')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    openWelcomeWizard({
      onPlayClickSfx: () => audioDeck?.playSfx('click'),
      onSelectPath: (choice, withSound) => handleWelcomeChoice(choice, withSound),
      onReplayBoot: () => launchPs2Boot(),
    });
  });

  document.getElementById('btn-arcade')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    deckCtrl?.close();
    audioPopupCtrl?.close();
    arcadeCtrl?.toggle();
  });

  document.getElementById('btn-deck')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    arcadeCtrl?.close();
    audioPopupCtrl?.close();
    deckCtrl?.toggle();
  });

  document.getElementById('btn-footer-audio')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    deckCtrl?.close();
    arcadeCtrl?.close();
    audioPopupCtrl?.toggle();
  });

  document
    .getElementById('btn-footer-glitch')
    ?.addEventListener('click', () => {
      audioDeck?.playSfx('click');
      toggleGlitchMode();
    });

  document.getElementById('btn-console-nav')?.addEventListener('click', () => {
    audioDeck?.playSfx('click');
    setConsoleOpen(!state.consoleOpen);
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      audioDeck?.playSfx('click');
      setConsoleOpen(!state.consoleOpen);
      return;
    }

    // PS1/PS2 Home menu keyboard navigation (ArrowUp / ArrowDown / Enter / Esc)
    if (
      state.consoleOpen ||
      state.activeTab !== 'INDEX' ||
      state.activeArticle ||
      deckCtrl?.isOpen() ||
      arcadeCtrl?.isOpen() ||
      audioPopupCtrl?.isOpen() ||
      isWelcomeOpen() ||
      isPs2BootOpen() ||
      document.querySelector('.optic-lightbox')
    ) {
      return;
    }

    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const items = getPortalMenuItems(state.homeMenuMode, getCurrentPortalCounts());
    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.selectedMenuIndex = (state.selectedMenuIndex + 1) % items.length;
      syncHomeMenuSelection(true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.selectedMenuIndex =
        (state.selectedMenuIndex - 1 + items.length) % items.length;
      syncHomeMenuSelection(true);
    } else if (
      (e.key === 'Escape' || e.key === 'Backspace') &&
      state.homeMenuMode !== 'root'
    ) {
      e.preventDefault();
      setHomeMenuMode('root');
    } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      const target = items[state.selectedMenuIndex];
      if (target) {
        e.preventDefault();
        if (target.action.type === 'mode') {
          setHomeMenuMode(target.action.mode);
        } else if (target.action.type === 'arcade') {
          audioDeck?.playSfx('click');
          arcadeCtrl?.open();
        } else {
          audioDeck?.playSfx('click');
          navigateToTab(target.action.tab, true, target.action.writingFilter);
        }
      }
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
  setGlobalOpticsFilter(state.optics);
  renderShell(appRoot);
  syncApiStatusBanner(getClientStatus());
  onClientStatusChange(syncApiStatusBanner);

  audioDeck = createAudioDeck((audioState) => {
    syncAudioUi(audioState);
  });
  audioDeck.setReactiveContext({ glitch: state.glitch, theme: state.theme });

  let alreadyCounted = false;
  try {
    alreadyCounted = window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1';
  } catch {
    alreadyCounted = false;
  }

  const [entries, updates, optics, albums, guestbook, visitsCount] =
    await Promise.all([
      fetchEntries(),
      fetchUpdates(15),
      fetchOptics(),
      fetchAlbums(),
      fetchGuestbook(50),
      alreadyCounted ? fetchVisits() : recordVisitHit(),
    ]);

  cachedEntries = entries;
  cachedUpdates = updates;
  cachedOptics = optics;
  cachedAlbums = albums;
  cachedGuestbook = guestbook;
  state.visits = visitsCount;
  if (!alreadyCounted && visitsCount !== null) {
    try {
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    } catch {
      // Ignore storage failure
    }
  }
  syncOdometer();

  void probeHealth();

  const deckHost = document.getElementById('deck-host');
  const deckBtn = document.getElementById('btn-deck');
  if (deckHost && audioDeck) {
    deckCtrl = mountDeckDrawer(deckHost, {
      audioDeck,
      initialTheme: state.theme,
      initialGlitch: state.glitch,
      initialOptics: state.optics,
      initialMotion: state.motion,
      updates: cachedUpdates,
      onSelectTheme: (theme) => setTheme(theme),
      onToggleGlitch: () => toggleGlitchMode(),
      onSelectOptics: (filter) => setOpticsFilter(filter),
      onToggleMotion: () => toggleMotion(),
      onOpenArticle: (slug) => {
        void openArticleBySlug(slug);
      },
      onOpenChange: (isOpen) => {
        if (deckBtn) {
          deckBtn.dataset.active = String(isOpen);
          deckBtn.setAttribute('aria-expanded', String(isOpen));
        }
      },
    });
  }

  const audioPopupHost = document.getElementById('audio-popup-host');
  if (audioPopupHost && audioDeck) {
    audioPopupCtrl = mountAudioPopup(audioPopupHost, audioDeck);
  }

  const arcadeHost = document.getElementById('arcade-host');
  const arcadeBtn = document.getElementById('btn-arcade');
  if (arcadeHost && audioDeck) {
    arcadeCtrl = mountArcadeModal(
      arcadeHost,
      audioDeck,
      () => audioPopupCtrl?.triggerPaddleSpike(),
      (isOpen) => {
        if (arcadeBtn) {
          arcadeBtn.dataset.active = String(isOpen);
          arcadeBtn.setAttribute('aria-expanded', String(isOpen));
        }
      },
    );
  }

  wireControls();

  const viewportEl = document.getElementById('console-viewport');
  const coordsEl = document.getElementById('viewport-coords');
  if (viewportEl) {
    ambientHud = createAmbientHud(viewportEl, coordsEl);
  }

  if (initialRoute.entrySlug) {
    await openArticleBySlug(initialRoute.entrySlug, false);
  } else {
    syncNavChrome(false);
    syncDocumentMeta();
    refreshStage();
  }

  runBootWipe();

  if (
    !state.consoleOpen &&
    state.activeTab === 'INDEX' &&
    !initialRoute.entrySlug &&
    shouldShowPs2Boot()
  ) {
    launchPs2Boot();
  }
}

void bootstrap();
