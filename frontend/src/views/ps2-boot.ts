// RAW GRITTY PS2 × SILENT HILL × 2002 SCREAMO-COVER GLITCH COLD BOOT (OPSI B)
// Pre-bakes a 640x360 offscreen high-contrast Xerox/crimson-burned photo collage from local seed assets
// for genuine 60fps horizontal pixel-slice tearing, crooked photo-scrap flashes, chaotic monoliths,
// 5 audio-synchronized glitch convulsions, and raw unneat Mode Select — 0% CPU once closed!

import type { AudioDeck, BootAudioHandle } from '../engine/audio-deck';
import { isMotionDisabled, scrambleText } from '../engine/y2k-fx';
import type { WelcomePathChoice } from './welcome';

const BOOT_SESSION_KEY = 'superposer_ps2_boot_seen';

const COLLAGE_SOURCES = [
  '/seed-media/portrait-ravif.webp',
  '/seed-media/wing-01.webp',
  '/seed-media/seam-01.webp',
  '/seed-media/seam-02.webp',
  '/seed-media/seam-03.webp',
] as const;

const MEMORY_GARBAGE = [
  '0x004F8A // READ_ERR',
  'SECT_09 :: CORRUPT',
  'DEAD_BEEF // 02:41',
  'MEMCARD_01 [UNSAFE]',
  'ASH_LINGERS // 0xFF',
  'SIGNAL_LOSS :: -94dB',
  'TRACK_04 :: NO_SYNC',
  'OTHERWORLD_MOUNT_OK',
] as const;

export interface Ps2BootOptions {
  audioDeck: AudioDeck;
  onSelectPath: (choice: WelcomePathChoice, keepSound: boolean) => void;
  onSkipSilent?: () => void;
}

interface Monolith {
  x: number;
  yOffset: number;
  w: number;
  h: number;
  z: number;
  tilt: number;
  phase: number;
  crimson: boolean;
}

interface FilmScratch {
  x: number;
  vx: number;
  alpha: number;
  broken: number;
}

interface GritSpeck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  crimson: boolean;
}

let activeRoot: HTMLElement | null = null;
let activeCleanup: (() => void) | null = null;

export function shouldShowPs2Boot(): boolean {
  try {
    return window.sessionStorage.getItem(BOOT_SESSION_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markPs2BootSeen(): void {
  try {
    window.sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    // Ignore storage write failure
  }
}

export function isPs2BootOpen(): boolean {
  return activeRoot !== null;
}

export function closePs2BootScreen(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (activeRoot) {
    activeRoot.remove();
    activeRoot = null;
  }
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createHeavyGritTile(): HTMLCanvasElement {
  const size = 128;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return tile;

  const img = tctx.createImageData(size, size);
  const d = img.data;
  let seed = 0x9e3779b9;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < d.length; i += 4) {
    const n = rand();
    if (n > 0.72) {
      d[i] = 232;
      d[i + 1] = 222;
      d[i + 2] = 214;
      d[i + 3] = Math.floor(42 + rand() * 54);
    } else if (n < 0.22) {
      d[i] = 8;
      d[i + 1] = 4;
      d[i + 2] = 5;
      d[i + 3] = Math.floor(60 + rand() * 70);
    } else {
      d[i + 3] = 0;
    }
  }
  tctx.putImageData(img, 0, 0);

  // Scanned analog hair streaks & dirt specks baked into tile
  tctx.fillStyle = 'rgba(240, 224, 210, 0.26)';
  tctx.fillRect(8, 22, 46, 1);
  tctx.fillRect(68, 92, 38, 1);
  tctx.fillStyle = 'rgba(220, 32, 54, 0.24)';
  tctx.fillRect(24, 58, 28, 1);
  return tile;
}

// Pre-bake 2 low-res PS2-crunch (640x360) high-contrast gritty collages ONCE
// 1. normalCanvas: dark charred crimson/amber/sepia-crushed layered photo collage
// 2. shockCanvas: high-contrast blood-red / inverted Xerox bleach-bypass frame
function bakeCollageCanvases(images: Array<HTMLImageElement | null>): {
  normal: HTMLCanvasElement;
  shock: HTMLCanvasElement;
} {
  const cw = 640;
  const ch = 360;
  const normal = document.createElement('canvas');
  normal.width = cw;
  normal.height = ch;
  const nctx = normal.getContext('2d', { willReadFrequently: true });

  const shock = document.createElement('canvas');
  shock.width = cw;
  shock.height = ch;
  const sctx = shock.getContext('2d', { willReadFrequently: true });

  if (!nctx || !sctx) return { normal, shock };

  nctx.fillStyle = '#070506';
  nctx.fillRect(0, 0, cw, ch);

  // Raw overlapping multi-asset collage placements (asymmetric, crooked, gritty)
  const placements: ReadonlyArray<{
    imgIdx: number;
    x: number;
    y: number;
    w: number;
    h: number;
    rot: number;
    alpha: number;
  }> = [
    { imgIdx: 1, x: -20, y: -30, w: 300, h: 420, rot: -0.04, alpha: 0.65 },
    { imgIdx: 2, x: 200, y: -20, w: 460, h: 250, rot: 0.03, alpha: 0.55 },
    { imgIdx: 0, x: 310, y: -24, w: 310, h: 400, rot: 0.05, alpha: 0.78 },
    { imgIdx: 3, x: -10, y: 185, w: 360, h: 195, rot: -0.035, alpha: 0.58 },
    { imgIdx: 4, x: 180, y: 145, w: 280, h: 195, rot: 0.025, alpha: 0.52 },
  ];

  for (const p of placements) {
    const im = images[p.imgIdx];
    if (!im) continue;
    nctx.save();
    nctx.globalAlpha = p.alpha;
    nctx.translate(p.x + p.w * 0.5, p.y + p.h * 0.5);
    nctx.rotate(p.rot);
    nctx.drawImage(im, -p.w * 0.5, -p.h * 0.5, p.w, p.h);
    nctx.restore();
  }

  // Pixel-level 4x4 Bayer + Xerox crimson/amber/charcoal grade ONCE (0% per-frame cost!)
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const frame = nctx.getImageData(0, 0, cw, ch);
  const src = frame.data;
  const shockFrame = sctx.createImageData(cw, ch);
  const sd = shockFrame.data;

  for (let y = 0; y < ch; y++) {
    const brow = bayer[y & 3];
    const scanDim = (y & 1) === 0 ? 0.84 : 1.0;
    for (let x = 0; x < cw; x++) {
      const idx = (y * cw + x) * 4;
      const lum0 = 0.3 * src[idx] + 0.59 * src[idx + 1] + 0.11 * src[idx + 2];
      const thresh = (brow[x & 3] / 16 - 0.5) * 62;

      // Crushed high-contrast photocopy / Silent Hill thermal red-amber-obsidian grade
      const c = Math.max(0, Math.min(255, (lum0 - 92) * 1.85 + 82 + thresh));
      const t = c / 255;

      // Normal dark gritty collage: charred black -> dried blood -> burned amber highlights
      let nr: number;
      let ng: number;
      let nb: number;
      if (t < 0.32) {
        nr = 10 + t * 55;
        ng = 6 + t * 24;
        nb = 9 + t * 28;
      } else if (t < 0.72) {
        const u = (t - 0.32) / 0.4;
        nr = 28 + u * 150;
        ng = 14 + u * 34;
        nb = 16 + u * 26;
      } else {
        const u = (t - 0.72) / 0.28;
        nr = 178 + u * 64;
        ng = 48 + u * 136;
        nb = 42 + u * 68;
      }
      src[idx] = Math.min(255, nr * scanDim);
      src[idx + 1] = Math.min(255, ng * scanDim);
      src[idx + 2] = Math.min(255, nb * scanDim);
      src[idx + 3] = 255;

      // Shock / inverted thermal X-ray crimson collage (inspired by uploaded ref #1 & #5!)
      const inv = 1 - t;
      sd[idx] = Math.min(255, (inv > 0.42 ? 235 : 22) + (t > 0.78 ? 255 : 0));
      sd[idx + 1] = Math.min(255, inv > 0.75 ? 168 : 14);
      sd[idx + 2] = Math.min(255, inv > 0.82 ? 120 : 28);
      sd[idx + 3] = 255;
    }
  }

  nctx.putImageData(frame, 0, 0);
  sctx.putImageData(shockFrame, 0, 0);

  // Add raw dark ink splatters & Xerox border dirt onto both baked canvases
  [nctx, sctx].forEach((c2d) => {
    c2d.strokeStyle = 'rgba(255, 224, 210, 0.14)';
    c2d.lineWidth = 1;
    c2d.strokeRect(18, 22, 162, 86);
    c2d.strokeRect(cw - 196, ch - 126, 172, 92);
    c2d.fillStyle = 'rgba(0, 0, 0, 0.45)';
    for (let k = 0; k < 18; k++) {
      const rx = (k * 97) % cw;
      const ry = (k * 61) % ch;
      c2d.fillRect(rx, ry, 2 + (k % 5), 2 + (k % 4));
    }
  });

  return { normal, shock };
}

export function openPs2BootScreen(opts: Ps2BootOptions): void {
  closePs2BootScreen();

  let keepSound = true;
  let stage: 'gate' | 'booting' | 'select' = 'gate';
  let audioHandle: BootAudioHandle | null = null;
  let fallbackStartMs = 0;
  let rafId = 0;
  let redDropTriggered = false;
  let logoTriggered = false;
  let selectTriggered = false;
  let aftershock1Done = false;
  let aftershock2Done = false;

  let bakedCollage: { normal: HTMLCanvasElement; shock: HTMLCanvasElement } | null = null;
  const loadedPhotos: Array<HTMLImageElement | null> = [];
  const gritTile = createHeavyGritTile();

  // Load seed photos once in background and bake PS2 low-res collage
  void Promise.all(COLLAGE_SOURCES.map(loadImg)).then((imgs) => {
    loadedPhotos.push(...imgs);
    bakedCollage = bakeCollageCanvases(imgs);
  });

  const root = document.createElement('div');
  root.className = 'ps2-boot';
  root.dataset.stage = 'gate';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Superposer Console Boot');

  root.innerHTML = `
    <canvas class="ps2-boot__canvas" id="ps2-boot-canvas" aria-hidden="true"></canvas>
    <div class="ps2-boot__scanlines" aria-hidden="true"></div>
    <div class="ps2-boot__vignette" aria-hidden="true"></div>
    <div class="ps2-boot__crt-line" id="ps2-boot-crt-line" aria-hidden="true"></div>
    <div class="ps2-boot__redflash" id="ps2-boot-redflash" aria-hidden="true"></div>

    <!-- Raw Crooked Photo Scrap Overlays (2002 Screamo / Silent Hill Collage DNA) -->
    <div class="ps2-boot__scraps" id="ps2-boot-scraps" aria-hidden="true">
      <div class="ps2-boot__scrap ps2-boot__scrap--a">
        <img src="/seed-media/seam-01.webp" alt="" />
        <span class="hud-pixel">FRAME 01A // BURN</span>
      </div>
      <div class="ps2-boot__scrap ps2-boot__scrap--b">
        <img src="/seed-media/seam-03.webp" alt="" />
        <span class="hud-pixel">ERR_FLASH // 23:18</span>
      </div>
      <div class="ps2-boot__scrap ps2-boot__scrap--c">
        <img src="/seed-media/portrait-ravif.webp" alt="" />
        <span class="hud-pixel">SUBJECT // 001</span>
      </div>
    </div>

    <!-- Erratic Scattered Raw Telemetry Stamps -->
    <div class="ps2-boot__hud ps2-boot__hud--tl hud-pixel" aria-hidden="true">
      <span class="ps2-boot__led"></span>
      <span>SUPERPOSER // PS-02 CORRUPT BIOS</span>
    </div>
    <div class="ps2-boot__hud ps2-boot__hud--tr hud-pixel" aria-hidden="true">
      <span id="ps2-boot-status">STANDBY ▪ MEMCARD 01</span>
    </div>
    <div class="ps2-boot__hud ps2-boot__hud--bl hud-pixel" aria-hidden="true">
      <span>NTSC-J ▪ 60HZ ▪ DO NOT REMOVE CARD</span>
    </div>
    <div class="ps2-boot__esrb hud-pixel" aria-hidden="true">
      <span class="ps2-boot__esrb-box">M</span>
      <span>PSYCHOLOGICAL<br/>SIGNAL</span>
    </div>

    <button
      type="button"
      class="ps2-boot__skip hud-pixel"
      id="btn-boot-skip"
    >
      [SKIP »]
    </button>

    <!-- STAGE 0: MINIMALIST FLOATING POWER-ON GATE -->
    <div class="ps2-boot__gate" id="ps2-boot-gate">
      <div class="ps2-boot__emblem" aria-hidden="true">
        <img src="/brand/icon.png" alt="" />
      </div>
      <h1 class="ps2-boot__gate-title hud-pixel">HOLLOW SPACE</h1>
      <p class="ps2-boot__gate-sub">ash lingers where the signal stayed</p>

      <button
        type="button"
        class="ps2-boot__power-btn hud-pixel"
        id="btn-boot-power"
      >
        <span class="ps2-boot__power-dot" aria-hidden="true"></span>
        <span>[ ▶ POWER ON ]</span>
      </button>

      <button
        type="button"
        class="ps2-boot__silent-link hud-pixel"
        id="btn-boot-silent"
      >
        enter silent / skip »
      </button>
    </div>

    <!-- STAGE 1: CHAOTIC OVERLAPPING WARNINGS & GLITCH LOGO -->
    <div class="ps2-boot__sequence" id="ps2-boot-sequence" hidden>
      <div class="ps2-boot__warn-cluster" id="ps2-boot-warn" hidden>
        <div class="ps2-boot__warn ps2-boot__warn--a hud-pixel">
          <div class="ps2-boot__warn-code">ERR_0x02 // DISC READ FAULT</div>
          <div class="ps2-boot__warn-msg">OTHERWORLD SECTOR BREACHED ▪ MEMCARD 01 LOCKED</div>
        </div>
        <div class="ps2-boot__warn ps2-boot__warn--b hud-pixel">
          <span>NO_CARRIER :: -94dB :: SIGNAL CORRUPTED</span>
        </div>
        <div class="ps2-boot__warn ps2-boot__warn--c hud-pixel">
          <span>DO NOT TURN OFF CONSOLE</span>
        </div>
      </div>

      <div class="ps2-boot__brand" id="ps2-boot-brand" hidden>
        <div class="ps2-boot__brand-mark" aria-hidden="true">
          <img src="/brand/icon.png" alt="" />
        </div>
        <div class="ps2-boot__brand-name hud-pixel" id="ps2-boot-title" data-text="SUPERPOSER">SUPERPOSER</div>
        <p class="ps2-boot__brand-whisper">ash lingers where the signal stayed</p>
      </div>
    </div>

    <!-- STAGE 2 (OPSI B): OPEN FRAMELESS MODE SELECT -->
    <div class="ps2-boot__select" id="ps2-boot-select" hidden>
      <div class="ps2-boot__select-head">
        <div class="ps2-boot__select-tape" aria-hidden="true">MEMCARD_01 // LOADED</div>
        <span class="ps2-boot__select-kicker hud-pixel">▪ SELECT SECTOR // PRESS START</span>
        <div class="ps2-boot__select-title hud-pixel">SUPERPOSER</div>
        <p class="ps2-boot__brand-whisper">ash lingers where the signal stayed</p>
      </div>

      <div class="ps2-boot__doors">
        <button
          type="button"
          class="ps2-boot__door ps2-boot__door--work"
          data-boot-choice="work"
        >
          <span class="ps2-boot__door-head hud-pixel">
            <span class="ps2-boot__door-num">01 / WORK</span>
            <span class="ps2-boot__door-tag">[SERIOUS]</span>
          </span>
          <span class="ps2-boot__door-name hud-pixel">DATA CENTER &amp; RPG PROFILE</span>
          <span class="ps2-boot__door-desc">
            Backend systems, interactive server nodes, tech notes &amp; character dossier.
          </span>
        </button>

        <button
          type="button"
          class="ps2-boot__door ps2-boot__door--personal"
          data-boot-choice="personal"
        >
          <span class="ps2-boot__door-head hud-pixel">
            <span class="ps2-boot__door-num">02 / PERSONAL</span>
            <span class="ps2-boot__door-tag">[VIBE]</span>
          </span>
          <span class="ps2-boot__door-name hud-pixel">NOTES, 35MM OPTICS &amp; GUESTBOOK</span>
          <span class="ps2-boot__door-desc">
            Torn archival notes, [MISC], 35mm filmstrip gallery, guestbook &amp; arcade.
          </span>
        </button>
      </div>

      <div class="ps2-boot__select-foot">
        <button
          type="button"
          class="ps2-boot__foot-btn hud-pixel"
          id="btn-boot-keep-sound"
          aria-pressed="true"
        >
          [AMBIENT SOUND: ON]
        </button>
        <button
          type="button"
          class="ps2-boot__foot-btn ps2-boot__foot-btn--title hud-pixel"
          data-boot-choice="title"
        >
          [03 TITLE SCREEN »]
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(root);
  activeRoot = root;

  const canvas = root.querySelector<HTMLCanvasElement>('#ps2-boot-canvas')!;
  const ctx = canvas.getContext('2d');
  const gritPattern = ctx ? ctx.createPattern(gritTile, 'repeat') : null;
  const gateEl = root.querySelector<HTMLElement>('#ps2-boot-gate')!;
  const seqEl = root.querySelector<HTMLElement>('#ps2-boot-sequence')!;
  const warnEl = root.querySelector<HTMLElement>('#ps2-boot-warn')!;
  const brandEl = root.querySelector<HTMLElement>('#ps2-boot-brand')!;
  const brandTitleEl = root.querySelector<HTMLElement>('#ps2-boot-title')!;
  const selectEl = root.querySelector<HTMLElement>('#ps2-boot-select')!;
  const crtLineEl = root.querySelector<HTMLElement>('#ps2-boot-crt-line')!;
  const redFlashEl = root.querySelector<HTMLElement>('#ps2-boot-redflash')!;
  const scrapsEl = root.querySelector<HTMLElement>('#ps2-boot-scraps')!;
  const statusEl = root.querySelector<HTMLElement>('#ps2-boot-status')!;
  const keepSoundBtn = root.querySelector<HTMLButtonElement>('#btn-boot-keep-sound')!;

  let width = 1;
  let height = 1;
  let dpr = 1;

  const updateSize = (): void => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  updateSize();
  window.addEventListener('resize', updateSize);

  // Deliberately UNNEAT, asymmetric, crooked PS2 monolith clusters
  const monoliths: Monolith[] = Array.from({ length: 22 }, (_, i) => {
    const cluster = i % 3 === 0 ? 0.14 : i % 3 === 1 ? 0.84 : 0.5;
    const jitter = Math.sin(i * 4.7) * 0.22;
    return {
      x: Math.max(0.04, Math.min(0.96, cluster + jitter)),
      yOffset: Math.cos(i * 3.1) * 95,
      w: 10 + ((i * 19) % 44),
      h: 75 + ((i * 73) % 270),
      z: 0.4 + ((i * 23) % 10) * 0.07,
      tilt: ((i % 5) - 2) * 0.025,
      phase: i * 0.83,
      crimson: i % 2 === 0,
    };
  });

  // Vertical aged celluloid film scratches
  const scratches: FilmScratch[] = Array.from({ length: 9 }, (_, i) => ({
    x: ((i * 31 + 7) % 94 + 3) / 100,
    vx: ((i % 3) - 1) * 0.004,
    alpha: 0.16 + (i % 4) * 0.08,
    broken: 0.2 + (i % 4) * 0.18,
  }));

  const specks: GritSpeck[] = Array.from({ length: 65 }, (_, i) => ({
    x: ((i * 41) % 100) / 100,
    y: ((i * 67) % 100) / 100,
    vx: ((i % 7) - 3) * 0.0011,
    vy: -0.0014 - (i % 5) * 0.0009,
    size: i % 5 === 0 ? 3 : i % 2 === 0 ? 2 : 1.5,
    alpha: 0.24 + (i % 4) * 0.15,
    crimson: i % 3 === 0,
  }));

  let gritTick = 0;
  let gritOx = 0;
  let gritOy = 0;

  const getElapsedSec = (): number => {
    if (audioHandle && audioHandle.ctx.state === 'running') {
      return Math.max(0, audioHandle.ctx.currentTime - audioHandle.startTime);
    }
    return Math.max(0, (performance.now() - fallbackStartMs) * 0.001);
  };

  const enterSelectStage = (immediate = false): void => {
    if (stage === 'select') return;
    stage = 'select';
    root.dataset.stage = 'select';
    gateEl.hidden = true;
    seqEl.hidden = true;
    warnEl.hidden = true;
    brandEl.hidden = true;
    redFlashEl.classList.remove('is-active');
    root.classList.remove('is-shock', 'is-micro-glitch');
    selectEl.hidden = false;
    statusEl.textContent = 'MEMCARD 01 ▪ READY';
    if (!immediate) {
      selectEl.classList.remove('glitch-popup-in');
      void selectEl.offsetWidth;
      selectEl.classList.add('glitch-popup-in');
    }
  };

  const finishAndClose = (choice: WelcomePathChoice, enableSound: boolean): void => {
    markPs2BootSeen();
    audioHandle?.stop();
    audioHandle = null;

    if (isMotionDisabled()) {
      closePs2BootScreen();
      opts.onSelectPath(choice, enableSound);
      return;
    }

    root.classList.add('is-exiting');
    window.setTimeout(() => {
      closePs2BootScreen();
      opts.onSelectPath(choice, enableSound);
    }, 220);
  };

  const drawCanvas = (now: number): void => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);

    const t = stage === 'booting' ? getElapsedSec() : (now * 0.001) % 60;
    const isMicro1 = stage === 'booting' && t >= 0.42 && t < 0.56;
    const isMicro2 = stage === 'booting' && t >= 0.78 && t < 0.94;
    const isDrop = stage === 'booting' && t >= 1.18 && t < 1.56;
    const isAfter1 = stage === 'booting' && t >= 1.74 && t < 1.84;
    const isAfter2 = stage === 'booting' && t >= 2.04 && t < 2.15;
    const isAnyGlitch = isMicro1 || isMicro2 || isDrop || isAfter1 || isAfter2;
    const isPostDrop = stage === 'booting' && t >= 1.56;
    const isSelect = stage === 'select';

    // 1. Base charred obsidian
    ctx.fillStyle = isDrop ? '#1c0206' : '#050406';
    ctx.fillRect(0, 0, width, height);

    // 2. GRITTY MULTI-ASSET COLLAGE BACKDROP WITH REAL HORIZONTAL PIXEL-SLICE TEARING!
    if (bakedCollage) {
      const useShock =
        isDrop ||
        (isMicro1 && Math.random() > 0.35) ||
        (isMicro2 && Math.random() > 0.45) ||
        isAfter1 ||
        isAfter2;
      const srcCanvas = useShock ? bakedCollage.shock : bakedCollage.normal;
      const sw = srcCanvas.width;
      const sh = srcCanvas.height;

      const baseAlpha = isDrop
        ? 0.92
        : isMicro1 || isMicro2
          ? 0.78
          : stage === 'gate'
            ? 0.44
            : isSelect
              ? 0.38
              : 0.62;

      ctx.save();
      ctx.globalAlpha = baseAlpha;
      const baseShiftX = isDrop ? (Math.random() - 0.5) * 28 : isAnyGlitch ? (Math.random() - 0.5) * 14 : 0;
      const baseShiftY = isDrop ? (Math.random() - 0.5) * 14 : 0;
      ctx.drawImage(srcCanvas, baseShiftX, baseShiftY, width, height);

      // Horizontal ripped VHS pixel-slice displacement (fast 2D blit!)
      const sliceCount = isDrop ? 16 : isAnyGlitch ? 9 : Math.random() < 0.32 ? 3 : 0;
      for (let i = 0; i < sliceCount; i++) {
        const syRatio = Math.random() * 0.92;
        const shRatio = isDrop ? 0.02 + Math.random() * 0.11 : 0.012 + Math.random() * 0.05;
        const dx = (Math.random() - 0.5) * (isDrop ? 130 : isAnyGlitch ? 64 : 26);
        ctx.drawImage(
          srcCanvas,
          0,
          Math.floor(syRatio * sh),
          sw,
          Math.max(2, Math.floor(shRatio * sh)),
          dx,
          Math.floor(syRatio * height),
          width,
          Math.max(4, Math.floor(shRatio * height)),
        );
      }

      // RGB Ghost / Double-Exposure Red Offset Pass
      if (isAnyGlitch || stage === 'booting') {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = isDrop ? 0.42 : isAnyGlitch ? 0.3 : 0.14;
        const gx = isDrop ? 18 : isAnyGlitch ? 9 : 4;
        ctx.drawImage(bakedCollage.shock, gx, -3, width, height);
      }
      ctx.restore();
    }

    // 3. Crooked Burnt Photo Cutout Flashes during Micro-Convulsion #2 & Drop (Ref #1/#3 DNA!)
    if ((isMicro2 || isDrop) && loadedPhotos.length > 0) {
      const pic = loadedPhotos[isDrop ? 0 : 2] ?? loadedPhotos[0];
      if (pic) {
        const fw = Math.min(260, width * 0.36);
        const fh = fw * 0.68;
        const fx = isDrop ? width * 0.12 + (Math.random() - 0.5) * 30 : width * 0.62;
        const fy = isDrop ? height * 0.56 + (Math.random() - 0.5) * 24 : height * 0.16;
        ctx.save();
        ctx.translate(fx + fw * 0.5, fy + fh * 0.5);
        ctx.rotate(isDrop ? -0.07 : 0.05);
        ctx.globalAlpha = isDrop ? 0.72 : 0.58;
        ctx.drawImage(pic, -fw * 0.5, -fh * 0.5, fw, fh);
        ctx.strokeStyle = isDrop ? '#ff2442' : '#e8b878';
        ctx.lineWidth = 2;
        ctx.strokeRect(-fw * 0.5, -fh * 0.5, fw, fh);
        ctx.restore();
      }
    }

    // 4. Chaotic Unneat Crooked PS2 Monolith Shards
    const riseProgress =
      stage === 'gate'
        ? 0.45
        : stage === 'select'
          ? 0.68
          : Math.min(1.15, Math.max(0.1, (t - 0.18) / 0.88));
    const partAmount = isSelect ? 0.85 : isPostDrop ? Math.min(0.85, (t - 1.56) / 0.5) : 0;

    for (const m of monoliths) {
      const sideDir = m.x < 0.5 ? -1 : 1;
      const mx = (m.x + sideDir * partAmount * 0.12) * width;
      const mw = m.w * (width < 640 ? 0.72 : 1) * m.z;
      const mh = m.h * riseProgress * (0.85 + Math.sin(t * 1.4 + m.phase) * 0.12);
      const jx = isDrop ? (Math.random() - 0.5) * 28 : isAnyGlitch ? (Math.random() - 0.5) * 10 : 0;
      const my = height * 0.5 + m.yOffset - mh * 0.5;

      ctx.save();
      ctx.translate(mx + jx, my + mh * 0.5);
      ctx.rotate(m.tilt + (isDrop ? (Math.random() - 0.5) * 0.06 : 0));
      ctx.fillStyle = isDrop
        ? 'rgba(255, 22, 52, 0.24)'
        : m.crimson
          ? 'rgba(186, 20, 44, 0.16)'
          : 'rgba(12, 16, 22, 0.48)';
      ctx.fillRect(-mw * 0.5, -mh * 0.5, mw, mh);
      ctx.strokeStyle = isDrop
        ? 'rgba(255, 112, 128, 0.8)'
        : m.crimson
          ? 'rgba(220, 38, 62, 0.48)'
          : 'rgba(186, 208, 224, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(-mw * 0.5) + 0.5, Math.round(-mh * 0.5) + 0.5, Math.round(mw), Math.round(mh));
      ctx.restore();
    }

    // 5. Erratic Memory-Dump Hex Strings & Corrupted Bars
    ctx.font = '12px "Lucida Console", monospace';
    ctx.textBaseline = 'top';
    const dumpCount = isDrop ? 10 : isAnyGlitch ? 5 : 2;
    for (let i = 0; i < dumpCount; i++) {
      if (!isAnyGlitch && Math.random() > 0.22) continue;
      const msg = MEMORY_GARBAGE[(i + Math.floor(now / 90)) % MEMORY_GARBAGE.length];
      const gx = Math.round((((i * 37 + Math.floor(now / 130) * 19) % 82) + 4) * 0.01 * width);
      const gy = Math.round((((i * 53 + Math.floor(now / 110) * 13) % 84) + 8) * 0.01 * height);
      ctx.fillStyle = isDrop
        ? 'rgba(255, 210, 214, 0.85)'
        : i % 2 === 0
          ? 'rgba(220, 38, 62, 0.55)'
          : 'rgba(182, 214, 232, 0.42)';
      ctx.fillText(msg, gx, gy);
    }

    // 6. Aged Vertical Celluloid Film Scratches
    for (const s of scratches) {
      s.x = (s.x + s.vx * (isAnyGlitch ? 3 : 0.4) + 1) % 1;
      const sx = Math.round(s.x * width) + 0.5;
      ctx.strokeStyle = isDrop
        ? `rgba(255, 226, 218, ${(s.alpha * 1.4).toFixed(2)})`
        : `rgba(226, 218, 206, ${(s.alpha * 0.72).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, Math.round(height * s.broken));
      ctx.moveTo(sx + 1, Math.round(height * (s.broken + 0.08)));
      ctx.lineTo(sx, height);
      ctx.stroke();
    }

    // 7. Aggressive Corrupted Static Bars & RGB Tears
    const barCount = isDrop ? 22 : isAnyGlitch ? 12 : 4;
    for (let i = 0; i < barCount; i++) {
      if (!isAnyGlitch && Math.random() > 0.38) continue;
      const ty = Math.round(Math.random() * height);
      const th = isDrop ? 2 + Math.floor(Math.random() * 18) : 1 + Math.floor(Math.random() * 5);
      const tw = isDrop ? width : Math.round(width * (0.18 + Math.random() * 0.72));
      const tx = isDrop ? 0 : Math.round(Math.random() * (width - tw));
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(72, 206, 255, 0.34)'
          : i % 4 === 1
            ? 'rgba(255, 24, 52, 0.48)'
            : i % 4 === 2
              ? 'rgba(232, 184, 120, 0.28)'
              : 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(tx, ty, tw, th);
    }

    // 8. Heavy Pre-Baked Stepped Film-Grit Overlay (zero per-pixel loop!)
    if (gritPattern) {
      if (now - gritTick > (isAnyGlitch ? 45 : 75)) {
        gritTick = now;
        gritOx = (gritOx + 43) % 128;
        gritOy = (gritOy + 71) % 128;
      }
      ctx.save();
      ctx.globalAlpha = isDrop ? 0.78 : isAnyGlitch ? 0.62 : 0.42;
      ctx.translate(-gritOx, -gritOy);
      ctx.fillStyle = gritPattern;
      ctx.fillRect(gritOx, gritOy, width, height);
      ctx.restore();
    }

    // 9. Silent Hill Ash & Crimson Ember Specks
    for (const e of specks) {
      e.x = (e.x + e.vx + 1) % 1;
      e.y = (e.y + e.vy + 1) % 1;
      ctx.fillStyle =
        e.crimson || isDrop
          ? `rgba(255, 62, 82, ${e.alpha.toFixed(2)})`
          : `rgba(234, 224, 212, ${(e.alpha * 0.75).toFixed(2)})`;
      ctx.fillRect(Math.round(e.x * width), Math.round(e.y * height), e.size, e.size);
    }

    // 10. Audio-Locked Stage Milestones (5 Synced Glitch Events!)
    if (stage === 'booting') {
      root.classList.toggle('is-micro-glitch', isMicro1 || isMicro2 || isAfter1 || isAfter2);
      scrapsEl.classList.toggle('is-flashing', isMicro2 || isDrop);

      if (t >= 0.34 && t < 0.78) {
        statusEl.textContent = isMicro1 ? 'RETRY // SECTOR 04' : 'LOADING // MONOLITH BIOS';
      } else if (t >= 0.78 && t < 1.18) {
        statusEl.textContent = 'WARN // SIGNAL DRIFT -94dB';
      }

      if (t >= 1.18 && !redDropTriggered) {
        redDropTriggered = true;
        statusEl.textContent = 'ERR_0x02 // OTHERWORLD BREACH';
        warnEl.hidden = false;
        redFlashEl.classList.add('is-active');
        root.classList.add('is-shock');
      }

      if (t >= 1.56 && !logoTriggered) {
        logoTriggered = true;
        statusEl.textContent = 'SYNC LOCKED // SUPERPOSER';
        warnEl.hidden = true;
        redFlashEl.classList.remove('is-active');
        root.classList.remove('is-shock');
        brandEl.hidden = false;
        scrambleText(brandTitleEl, 'SUPERPOSER', 380);
      }

      if (t >= 1.74 && !aftershock1Done) {
        aftershock1Done = true;
        scrambleText(brandTitleEl, 'SUPERPOSER', 140);
      }

      if (t >= 2.04 && !aftershock2Done) {
        aftershock2Done = true;
        scrambleText(brandTitleEl, 'SUPERPOSER', 160);
      }

      if (t >= 2.52 && !selectTriggered) {
        selectTriggered = true;
        enterSelectStage(false);
      }
    }
  };

  const loop = (now: number): void => {
    if (!activeRoot) return;
    drawCanvas(now);
    rafId = window.requestAnimationFrame(loop);
  };

  const startBootSequence = (): void => {
    if (stage !== 'gate') return;

    if (isMotionDisabled()) {
      opts.audioDeck.setEnabled(true);
      enterSelectStage(true);
      return;
    }

    stage = 'booting';
    root.dataset.stage = 'booting';
    gateEl.hidden = true;
    seqEl.hidden = false;
    statusEl.textContent = 'IGNITING CRT // 60HZ';

    crtLineEl.classList.add('is-igniting');
    fallbackStartMs = performance.now();
    audioHandle = opts.audioDeck.playBootSequence();
  };

  root.querySelector('#btn-boot-power')?.addEventListener('click', () => {
    startBootSequence();
  });

  root.querySelector('#btn-boot-silent')?.addEventListener('click', () => {
    keepSound = false;
    markPs2BootSeen();
    closePs2BootScreen();
    opts.onSkipSilent?.();
  });

  root.querySelector('#btn-boot-skip')?.addEventListener('click', () => {
    audioHandle?.stop();
    audioHandle = null;
    if (stage === 'booting') {
      enterSelectStage(false);
    } else {
      markPs2BootSeen();
      closePs2BootScreen();
      opts.onSkipSilent?.();
    }
  });

  keepSoundBtn.addEventListener('click', () => {
    keepSound = !keepSound;
    keepSoundBtn.setAttribute('aria-pressed', String(keepSound));
    keepSoundBtn.textContent = keepSound
      ? '[AMBIENT SOUND: ON]'
      : '[AMBIENT SOUND: OFF]';
    if (keepSound) opts.audioDeck.playSfx('click');
  });

  root.querySelectorAll<HTMLButtonElement>('[data-boot-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.dataset.bootChoice as WelcomePathChoice | undefined;
      if (!choice) return;
      finishAndClose(choice, keepSound);
    });
  });

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      audioHandle?.stop();
      audioHandle = null;
      if (stage === 'booting') {
        enterSelectStage(false);
      } else {
        markPs2BootSeen();
        closePs2BootScreen();
        opts.onSkipSilent?.();
      }
    } else if (stage === 'gate' && (e.key === 'Enter' || e.key === ' ')) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag !== 'BUTTON') {
        e.preventDefault();
        startBootSequence();
      }
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  if (!isMotionDisabled()) {
    rafId = window.requestAnimationFrame(loop);
  } else {
    drawCanvas(performance.now());
  }

  activeCleanup = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    audioHandle?.stop();
    audioHandle = null;
    window.removeEventListener('resize', updateSize);
    window.removeEventListener('keydown', handleKeyDown);
  };
}
