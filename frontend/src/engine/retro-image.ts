// Offscreen-cached Bayer 4x4 ordered dithering engine for <RetroImage>
// Supports instant 60fps retro filter cycling (GLITCH / STEEL / ICE / AMBER / MONO)
// with CRT scanlines and optional hover coords.

import { openOpticLightbox } from './lightbox';

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export type OpticsFilter = 'glitch' | 'steel' | 'ice' | 'amber' | 'mono';

export const OPTICS_FILTERS: readonly OpticsFilter[] = [
  'glitch',
  'steel',
  'ice',
  'amber',
  'mono',
];

export interface RetroImageOptions {
  src: string;
  alt: string;
  width: number;
  height: number;
  pixelStep?: number; // default 0.58 (within SPEC 0.55x-0.65x)
  className?: string;
  label?: string;
  coords?: string;
  caption?: string;
  lightbox?: boolean;
  filter?: OpticsFilter;
}

interface RegisteredRetro {
  canvas: HTMLCanvasElement;
  wrapper: HTMLElement;
  src: string;
  width: number;
  height: number;
  pixelStep: number;
}

const bayerCache = new Map<string, HTMLCanvasElement>();
const imagePromiseCache = new Map<string, Promise<HTMLImageElement>>();
const mountedInstances = new Set<RegisteredRetro>();
let activeGlobalFilter: OpticsFilter = 'glitch';

function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = imagePromiseCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
  imagePromiseCache.set(src, promise);
  return promise;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function renderBayerToOffscreen(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  pixelStep: number,
  filter: OpticsFilter,
): HTMLCanvasElement {
  const pw = Math.max(40, Math.round(targetW * pixelStep));
  const ph = Math.max(24, Math.round(targetH * pixelStep));

  const offscreen = document.createElement('canvas');
  offscreen.width = pw;
  offscreen.height = ph;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) return offscreen;

  // Center-cover crop matching CSS `object-fit: cover`
  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dstRatio = pw / ph;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) * 0.5;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);

  const frame = ctx.getImageData(0, 0, pw, ph);
  const data = frame.data;
  const srcData = filter === 'glitch' ? new Uint8ClampedArray(data) : null;
  const contrast =
    filter === 'glitch' ? 1.38 : filter === 'mono' ? 1.24 : 1.14;
  const ditherAmp =
    filter === 'glitch' ? 58 : filter === 'mono' ? 54 : 46;
  const quantStep =
    filter === 'glitch' ? 48 : filter === 'mono' ? 48 : 42;

  const band1 = Math.floor(ph * 0.22);
  const band2 = Math.floor(ph * 0.58);
  const band3 = Math.floor(ph * 0.81);

  for (let y = 0; y < ph; y++) {
    const row = BAYER4[y & 3];
    let tearShift = 0;
    if (filter === 'glitch') {
      if (y >= band1 && y < band1 + 4) tearShift = 4;
      else if (y >= band2 && y < band2 + 3) tearShift = -5;
      else if (y >= band3 && y < band3 + 3) tearShift = 3;
    }

    for (let x = 0; x < pw; x++) {
      const idx = (y * pw + x) * 4;
      const r0 = data[idx];
      const g0 = data[idx + 1];
      const b0 = data[idx + 2];

      const thresh = (row[x & 3] / 16 - 0.5) * ditherAmp;

      if (filter === 'glitch' && srcData) {
        const sxR = Math.min(pw - 1, Math.max(0, x + 2 + tearShift));
        const sxG = Math.min(pw - 1, Math.max(0, x + tearShift));
        const sxB = Math.min(pw - 1, Math.max(0, x - 2 + tearShift));

        const rSrc = srcData[(y * pw + sxR) * 4];
        const gSrc = srcData[(y * pw + sxG) * 4 + 1];
        const bSrc = srcData[(y * pw + sxB) * 4 + 2];

        const rq = clampByte(
          Math.round(((rSrc - 122) * contrast + 114 + thresh) / quantStep) *
            quantStep,
        );
        const gq = clampByte(
          Math.round(((gSrc - 122) * contrast + 114 + thresh) / quantStep) *
            quantStep,
        );
        const bq = clampByte(
          Math.round(((bSrc - 122) * contrast + 114 + thresh) / quantStep) *
            quantStep,
        );

        const lumG = 0.299 * rSrc + 0.587 * gSrc + 0.114 * bSrc;
        const isTearBand = tearShift !== 0;

        if (isTearBand && lumG > 110) {
          // Sharp crimson / cyan tear highlight band
          data[idx] = clampByte(Math.max(rq, tearShift > 0 ? 215 : 42));
          data[idx + 1] = clampByte(gq * 0.45 + (tearShift < 0 ? 110 : 14));
          data[idx + 2] = clampByte(Math.max(bq * 0.85, tearShift < 0 ? 215 : 46));
        } else if (lumG < 48) {
          // Crushed dark midnight void shadows
          data[idx] = clampByte(rq * 0.28);
          data[idx + 1] = clampByte(gq * 0.34);
          data[idx + 2] = clampByte(bq * 0.42);
        } else {
          // Glitchcore RGB-split dithered cyan/green/magenta midtones
          const crimsonBoost = rq > 180 && gq < 90 ? 1.28 : 0.92;
          data[idx] = clampByte(rq * crimsonBoost);
          data[idx + 1] = clampByte(gq * 0.95);
          data[idx + 2] = clampByte(bq * 1.12);
        }
        continue;
      }

      // Dithered original RGB
      const rc = clampByte(
        Math.round(((r0 - 128) * contrast + 128 + thresh) / quantStep) * quantStep,
      );
      const gc = clampByte(
        Math.round(((g0 - 128) * contrast + 128 + thresh) / quantStep) * quantStep,
      );
      const bc = clampByte(
        Math.round(((b0 - 128) * contrast + 128 + thresh) / quantStep) * quantStep,
      );

      let lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      lum = (lum - 128) * contrast + 128 + thresh;
      lum = clampByte(Math.round(lum / quantStep) * quantStep);
      const t = lum / 255;

      if (filter === 'steel') {
        // 2Advanced Steel-Blue Harmonizer (58% steel + 42% natural dither)
        const rs = 15 + t * 172;
        const gs = 27 + t * 194;
        const bs = 43 + t * 210;
        data[idx] = clampByte(rs * 0.58 + rc * 0.42);
        data[idx + 1] = clampByte(gs * 0.58 + gc * 0.42);
        data[idx + 2] = clampByte(bs * 0.58 + bc * 0.42);
      } else if (filter === 'ice') {
        // SpaceX 2002 Cyan-Cobalt Blueprint Optics
        const rs = 12 + t * 158;
        const gs = 44 + t * 204;
        const bs = 86 + t * 169;
        data[idx] = clampByte(rs * 0.72 + rc * 0.28);
        data[idx + 1] = clampByte(gs * 0.72 + gc * 0.28);
        data[idx + 2] = clampByte(bs * 0.72 + bc * 0.28);
      } else if (filter === 'amber') {
        // Warm CRT Phosphor / Sodium-Vapor Night Optics
        const rs = 26 + t * 226;
        const gs = 18 + t * 158;
        const bs = 12 + t * 88;
        data[idx] = clampByte(rs * 0.74 + rc * 0.26);
        data[idx + 1] = clampByte(gs * 0.74 + gc * 0.26);
        data[idx + 2] = clampByte(bs * 0.74 + bc * 0.26);
      } else {
        // Silver-Halide Archival High-Contrast Monochrome
        const m = 12 + t * 228;
        data[idx] = clampByte(m);
        data[idx + 1] = clampByte(m * 1.01);
        data[idx + 2] = clampByte(m * 1.03);
      }
    }
  }

  ctx.putImageData(frame, 0, 0);
  return offscreen;
}

function paintInstance(inst: RegisteredRetro, filter: OpticsFilter): void {
  const { src, width, height, pixelStep, canvas, wrapper } = inst;
  const cacheKey = `${src}|${width}x${height}|${pixelStep}|${filter}`;

  loadImage(src)
    .then((loaded) => {
      let cached = bayerCache.get(cacheKey);
      if (!cached) {
        cached = renderBayerToOffscreen(loaded, width, height, pixelStep, filter);
        bayerCache.set(cacheKey, cached);
      }

      if (canvas.width !== cached.width || canvas.height !== cached.height) {
        canvas.width = cached.width;
        canvas.height = cached.height;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cached, 0, 0);
      }
      wrapper.dataset.ready = 'true';
      wrapper.dataset.filter = filter;
    })
    .catch(() => {
      wrapper.dataset.ready = 'error';
    });
}

export function setGlobalOpticsFilter(filter: OpticsFilter): void {
  activeGlobalFilter = filter;
  for (const inst of mountedInstances) {
    if (!inst.wrapper.isConnected) {
      mountedInstances.delete(inst);
      continue;
    }
    paintInstance(inst, filter);
  }
}

export function createRetroImage(options: RetroImageOptions): HTMLElement {
  const {
    src,
    alt,
    width,
    height,
    pixelStep = 0.58,
    className = '',
    label,
    coords,
    caption,
    lightbox = false,
    filter = activeGlobalFilter,
  } = options;

  const wrapper = document.createElement('div');
  wrapper.className = `retro-img ${className}`.trim();
  wrapper.dataset.filter = filter;

  // Accessible fallback image underneath while Bayer canvas initializes
  const fallbackImg = document.createElement('img');
  fallbackImg.className = 'retro-img__base';
  fallbackImg.src = src;
  fallbackImg.alt = alt;
  fallbackImg.loading = 'eager';
  fallbackImg.decoding = 'async';

  const canvas = document.createElement('canvas');
  canvas.className = 'retro-img__dither';
  canvas.setAttribute('aria-hidden', 'true');

  const scanlines = document.createElement('span');
  scanlines.className = 'retro-img__scanlines';
  scanlines.setAttribute('aria-hidden', 'true');

  // Clean atmospheric overlay: zero arrows/reticles/brackets, optional hover coords only
  const hud = document.createElement('div');
  hud.className = 'retro-hud';
  hud.setAttribute('aria-hidden', 'true');
  if (coords) {
    hud.innerHTML = `<span class="retro-hud__coords hud-pixel">${coords}</span>`;
  }

  wrapper.append(fallbackImg, canvas, scanlines, hud);

  if (label) {
    const tag = document.createElement('span');
    tag.className = 'retro-img__tag hud-pixel';
    tag.textContent = label;
    wrapper.appendChild(tag);
  }

  if (lightbox) {
    wrapper.addEventListener('click', () => {
      openOpticLightbox({
        src,
        alt,
        caption: caption ?? alt,
        coords,
      });
    });
  }

  const inst: RegisteredRetro = {
    canvas,
    wrapper,
    src,
    width,
    height,
    pixelStep,
  };
  mountedInstances.add(inst);
  paintInstance(inst, filter);

  return wrapper;
}
