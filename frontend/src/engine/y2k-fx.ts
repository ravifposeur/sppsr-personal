// Y2K & Glitchcore Micro-FX: Telemetry Decode, Viewport Laser Sweep,
// Portrait Shutter Scan, Frame-Tear Flash & Memory Card Save Toast

const DECODE_GLYPHS = '0123456789ABCDEF▪»/-+';
const activeDecodeRafs = new WeakMap<HTMLElement, number>();
let activeToastTimer: number | null = null;
let activeToastEl: HTMLElement | null = null;

export function isMotionDisabled(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return true;
  }
  if (document.documentElement.dataset.motion === 'off') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function scrambleText(
  el: HTMLElement | null,
  finalText: string,
  durationMs = 150,
): void {
  if (!el) return;

  const prev = activeDecodeRafs.get(el);
  if (prev !== undefined) {
    window.cancelAnimationFrame(prev);
    activeDecodeRafs.delete(el);
  }

  if (isMotionDisabled() || finalText.length === 0) {
    el.textContent = finalText;
    return;
  }

  const startTs = performance.now();
  const len = finalText.length;

  const step = (now: number): void => {
    const progress = Math.min(1, (now - startTs) / Math.max(40, durationMs));
    const settled = Math.floor(progress * len);

    let out = '';
    for (let i = 0; i < len; i++) {
      const ch = finalText[i];
      if (i < settled || ch === ' ' || ch === '[' || ch === ']' || ch === '►' || ch === ':') {
        out += ch;
      } else {
        out += DECODE_GLYPHS[Math.floor(Math.random() * DECODE_GLYPHS.length)];
      }
    }

    el.textContent = out;
    if (progress < 1) {
      activeDecodeRafs.set(el, window.requestAnimationFrame(step));
    } else {
      el.textContent = finalText;
      activeDecodeRafs.delete(el);
    }
  };

  activeDecodeRafs.set(el, window.requestAnimationFrame(step));
}

export function triggerViewportScan(viewportEl: HTMLElement | null): void {
  if (!viewportEl || isMotionDisabled()) return;
  const sweepEl = viewportEl.querySelector<HTMLElement>('.viewport-scan-sweep');
  if (!sweepEl) return;
  sweepEl.classList.remove('is-scanning');
  void sweepEl.offsetWidth;
  sweepEl.classList.add('is-scanning');
}

export function triggerShutterScan(rootEl: HTMLElement | null): void {
  if (!rootEl || isMotionDisabled()) return;
  const overlayEl = rootEl.querySelector<HTMLElement>('.portrait-shutter-overlay');
  if (!overlayEl) return;
  overlayEl.classList.remove('is-shuttering');
  void overlayEl.offsetWidth;
  overlayEl.classList.add('is-shuttering');
}

export function triggerFrameTear(viewportEl: HTMLElement | null): void {
  if (!viewportEl || isMotionDisabled()) return;
  viewportEl.classList.remove('is-tearing');
  void viewportEl.offsetWidth;
  viewportEl.classList.add('is-tearing');
  window.setTimeout(() => {
    viewportEl.classList.remove('is-tearing');
  }, 160);
}

export function showMemcardToast(text: string): void {
  if (typeof document === 'undefined') return;
  if (activeToastTimer !== null) {
    window.clearTimeout(activeToastTimer);
    activeToastTimer = null;
  }
  if (activeToastEl) {
    activeToastEl.remove();
    activeToastEl = null;
  }

  const toast = document.createElement('div');
  toast.className = 'memcard-toast bevel-channel hud-pixel glitch-popup-in';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = text;
  document.body.appendChild(toast);
  activeToastEl = toast;

  activeToastTimer = window.setTimeout(() => {
    if (activeToastEl === toast) {
      toast.remove();
      activeToastEl = null;
    }
    activeToastTimer = null;
  }, 2200);
}
