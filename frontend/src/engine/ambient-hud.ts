// Silent Hill × Glitchcore Ambient CRT Canvas
// Renders a fractured rotating eclipse corona, corrupted hex/katakana edge data rain,
// drifting ash motes, wireframe octahedron, grid signal packets, periodic micro signal-tears,
// navigation pulse ripples, and desktop fine-pointer crosshair tracking.

import { isMotionDisabled } from './y2k-fx';

export interface AmbientHud {
  syncMotion: () => void;
  triggerPulse: () => void;
  destroy: () => void;
}

interface Packet {
  axis: 'x' | 'y';
  trackIdx: number;
  pos: number;
  speed: number;
  len: number;
}

interface PulseRing {
  startTs: number;
  duration: number;
  accent: boolean;
}

interface RainCol {
  side: 'left' | 'right';
  offsetRatio: number;
  y: number;
  speed: number;
  len: number;
  seed: number;
}

interface AshMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

const OCTA_VERTS: readonly (readonly [number, number, number])[] = [
  [0, 1.25, 0],
  [0, -1.25, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const OCTA_EDGES: readonly (readonly [number, number])[] = [
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 4], [4, 3], [3, 5], [5, 2],
];

const RAIN_GLYPHS = '0123456789ABCDEFアイウエオカキクケコサシスセソタチツテトナニヌネノ';
const DEFAULT_COORDS_TEXT = 'SYS NOMINAL ▪ GLITCHCORE';

function hexToRgba(raw: string, alpha: number, fallback: string): string {
  const clean = raw.trim();
  const match = clean.match(/^#([0-9a-f]{6})$/i);
  if (!match) return fallback;
  const num = parseInt(match[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function createAmbientHud(
  viewportEl: HTMLElement,
  coordsEl: HTMLElement | null,
): AmbientHud {
  const canvas = document.createElement('canvas');
  canvas.className = 'viewport-ambient';
  canvas.setAttribute('aria-hidden', 'true');
  viewportEl.insertBefore(canvas, viewportEl.firstChild);

  const ctx = canvas.getContext('2d');
  const isFinePointer = window.matchMedia('(pointer: fine)').matches;

  let width = 1;
  let height = 1;
  let dpr = 1;
  let rafId = 0;
  let lastDrawTs = 0;
  let startTs = performance.now();
  let destroyed = false;

  let accentHex = '#dc263e';
  let traceHex = '#6ec4e8';
  let isMaxGlitch = false;

  let pointerActive = false;
  let pointerX = 0;
  let pointerY = 0;
  let pulseCount = 0;
  let nextTearAt = performance.now() + 4500;
  let tearUntil = 0;

  const packets: Packet[] = [
    { axis: 'x', trackIdx: 1, pos: 0.12, speed: 0.085, len: 52 },
    { axis: 'x', trackIdx: 3, pos: 0.68, speed: -0.068, len: 42 },
    { axis: 'y', trackIdx: 2, pos: 0.25, speed: 0.072, len: 38 },
    { axis: 'y', trackIdx: 5, pos: 0.82, speed: -0.09, len: 46 },
  ];

  const rainCols: RainCol[] = [
    { side: 'left', offsetRatio: 0.015, y: -40, speed: 34, len: 13, seed: 3 },
    { side: 'left', offsetRatio: 0.042, y: 120, speed: 24, len: 10, seed: 11 },
    { side: 'left', offsetRatio: 0.075, y: 260, speed: 40, len: 15, seed: 19 },
    { side: 'right', offsetRatio: 0.02, y: 40, speed: 36, len: 14, seed: 7 },
    { side: 'right', offsetRatio: 0.05, y: -90, speed: 28, len: 11, seed: 23 },
    { side: 'right', offsetRatio: 0.085, y: 190, speed: 44, len: 16, seed: 29 },
  ];

  const ashMotes: AshMote[] = Array.from({ length: 24 }, (_, idx) => ({
    x: ((idx * 37) % 100) / 100,
    y: ((idx * 53) % 100) / 100,
    vx: ((idx % 5) - 2) * 0.0028,
    vy: 0.004 + (idx % 4) * 0.0025,
    size: idx % 3 === 0 ? 2 : 1.5,
    alpha: 0.14 + (idx % 4) * 0.05,
  }));

  const pulses: PulseRing[] = [];

  const sampleThemeVars = (): void => {
    const styles = getComputedStyle(document.documentElement);
    accentHex = styles.getPropertyValue('--signal-accent').trim() || '#dc263e';
    traceHex = styles.getPropertyValue('--scope-trace').trim() || '#6ec4e8';
    isMaxGlitch = document.documentElement.dataset.glitch === 'max';
  };

  const updateSize = (): void => {
    const rect = viewportEl.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };

  const renderFrame = (now: number, isStatic = false): void => {
    if (!ctx) return;

    const elapsed = isStatic ? 12.4 : (now - startTs) * 0.001;
    const isNarrow = width < 640;
    const boost = isMaxGlitch ? 1.55 : 1.0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Corrupted Hex / Half-Width Katakana Data Rain along outer edges
    ctx.font = '11px "Lucida Console", monospace';
    ctx.textBaseline = 'top';
    const rainAlphaBase = Math.min(0.45, (isNarrow ? 0.14 : 0.2) * boost);
    for (const col of rainCols) {
      if (!isStatic) {
        col.y += col.speed * 0.016 * (isMaxGlitch ? 1.45 : 1);
        if (col.y - col.len * 13 > height + 40) {
          col.y = -30;
        }
      }
      const x =
        col.side === 'left'
          ? width * col.offsetRatio
          : width - width * col.offsetRatio - 10;

      for (let i = 0; i < col.len; i++) {
        const gy = col.y - i * 13;
        if (gy < -16 || gy > height + 16) continue;
        const charIdx =
          (col.seed + i * 7 + Math.floor(elapsed * 4)) % RAIN_GLYPHS.length;
        const fade = 1 - i / col.len;
        if (i === 0) {
          ctx.fillStyle = hexToRgba(
            accentHex,
            Math.min(0.75, 0.42 * boost),
            'rgba(220,38,62,0.42)',
          );
        } else {
          ctx.fillStyle = hexToRgba(
            traceHex,
            rainAlphaBase * fade,
            'rgba(110,196,232,0.18)',
          );
        }
        ctx.fillText(RAIN_GLYPHS[charIdx], Math.round(x), Math.round(gy));
      }
    }

    // 2. Fractured Eclipse Ring (dark void core + jagged segmented crimson corona)
    const ex = isNarrow ? width * 0.52 : width * 0.72;
    const ey = isNarrow ? height * 0.26 : height * 0.34;
    const er = Math.min(width, height) * (isNarrow ? 0.2 : 0.24);

    ctx.save();
    ctx.translate(ex, ey);

    // Outer dashed orbital ring
    ctx.strokeStyle = hexToRgba(
      traceHex,
      Math.min(0.32, 0.14 * boost),
      'rgba(110,196,232,0.14)',
    );
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, er * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating radial jagged corona rays (uploaded glitchcore eclipse DNA)
    ctx.rotate(elapsed * 0.09);
    const rays = 36;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      const jitter = ((i * 17 + 5) % 7) * 0.06;
      const r0 = er * 0.94;
      const r1 = er * (1.14 + jitter + (i % 5 === 0 ? 0.18 : 0));
      ctx.strokeStyle =
        i % 4 === 0
          ? hexToRgba(traceHex, Math.min(0.42, 0.18 * boost), 'rgba(110,196,232,0.18)')
          : hexToRgba(accentHex, Math.min(0.58, 0.28 * boost), 'rgba(220,38,62,0.28)');
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Inner fractured arcs
    ctx.strokeStyle = hexToRgba(
      accentHex,
      Math.min(0.68, 0.34 * boost),
      'rgba(220,38,62,0.34)',
    );
    ctx.lineWidth = 2;
    for (let seg = 0; seg < 4; seg++) {
      const a0 = seg * (Math.PI / 2) + elapsed * 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, er, a0, a0 + 1.1);
      ctx.stroke();
    }

    // Dark eclipse void disc
    ctx.fillStyle = 'rgba(4, 5, 8, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, er * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Rotating 3D wireframe octahedron / diamond prism
    const ox = isNarrow ? width * 0.82 : width * 0.54;
    const oy = isNarrow ? height * 0.14 : height * 0.2;
    const scale = isNarrow ? 22 : 32;
    const rotY = elapsed * 0.46;
    const rotX = 0.5 + Math.sin(elapsed * 0.34) * 0.2;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    const projected: Array<[number, number]> = OCTA_VERTS.map(([vx, vy, vz]) => {
      const x1 = vx * cosY - vz * sinY;
      const z1 = vx * sinY + vz * cosY;
      const y2 = vy * cosX - z1 * sinX;
      const z2 = vy * sinX + z1 * cosX;
      const persp = 3.6 / (3.6 + z2);
      return [ox + x1 * scale * persp, oy + y2 * scale * persp];
    });

    ctx.strokeStyle = hexToRgba(
      traceHex,
      Math.min(0.42, 0.22 * boost),
      'rgba(110,196,232,0.22)',
    );
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of OCTA_EDGES) {
      ctx.moveTo(projected[a][0], projected[a][1]);
      ctx.lineTo(projected[b][0], projected[b][1]);
    }
    ctx.stroke();

    for (let i = 0; i < projected.length; i++) {
      const [px, py] = projected[i];
      ctx.fillStyle =
        i < 2
          ? hexToRgba(accentHex, Math.min(0.85, 0.58 * boost), 'rgba(220,38,62,0.58)')
          : hexToRgba(traceHex, Math.min(0.75, 0.48 * boost), 'rgba(110,196,232,0.48)');
      ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
    }

    // 4. Silent Hill drifting ash / static dust motes
    for (const m of ashMotes) {
      if (!isStatic) {
        m.x = (m.x + m.vx + 1) % 1;
        m.y = (m.y + m.vy + 1) % 1;
      }
      ctx.fillStyle = `rgba(216, 222, 232, ${(m.alpha * (isMaxGlitch ? 1.35 : 1)).toFixed(3)})`;
      ctx.fillRect(Math.round(m.x * width), Math.round(m.y * height), m.size, m.size);
    }

    // 5. Gliding 1px grid signal packets
    for (const p of packets) {
      if (!isStatic) {
        p.pos = (p.pos + p.speed * 0.016 + 1) % 1;
      }
      if (p.axis === 'x') {
        const y = ((p.trackIdx * 80) % Math.max(80, height - 40)) + 20;
        const headX = p.pos * width;
        const tailX = headX - Math.sign(p.speed) * p.len;
        const grad = ctx.createLinearGradient(tailX, y, headX, y);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(
          1,
          hexToRgba(traceHex, Math.min(0.55, 0.28 * boost), 'rgba(110,196,232,0.28)'),
        );
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tailX, y + 0.5);
        ctx.lineTo(headX, y + 0.5);
        ctx.stroke();
        ctx.fillStyle = hexToRgba(accentHex, 0.65, 'rgba(220,38,62,0.65)');
        ctx.fillRect(Math.round(headX) - 1, Math.round(y), 2, 2);
      } else {
        const x = ((p.trackIdx * 120) % Math.max(120, width - 40)) + 20;
        const headY = p.pos * height;
        const tailY = headY - Math.sign(p.speed) * p.len;
        const grad = ctx.createLinearGradient(x, tailY, x, headY);
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(
          1,
          hexToRgba(accentHex, Math.min(0.5, 0.24 * boost), 'rgba(220,38,62,0.24)'),
        );
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, tailY);
        ctx.lineTo(x + 0.5, headY);
        ctx.stroke();
        ctx.fillStyle = hexToRgba(traceHex, 0.55, 'rgba(110,196,232,0.55)');
        ctx.fillRect(Math.round(x), Math.round(headY) - 1, 2, 2);
      }
    }

    // 6. Periodic Horizontal Micro Signal-Tear (every ~7s STD / ~3s MAX)
    if (!isStatic) {
      if (now >= nextTearAt) {
        tearUntil = now + (isMaxGlitch ? 130 : 90);
        nextTearAt = now + (isMaxGlitch ? 2600 + Math.random() * 1400 : 6200 + Math.random() * 2600);
      }
      if (now < tearUntil) {
        const ty = Math.round(((Math.sin(now * 0.13) + 1) * 0.5) * Math.max(40, height - 20));
        ctx.fillStyle = hexToRgba(accentHex, isMaxGlitch ? 0.34 : 0.2, 'rgba(220,38,62,0.2)');
        ctx.fillRect(0, ty, width, 3);
        ctx.fillStyle = hexToRgba(traceHex, isMaxGlitch ? 0.28 : 0.16, 'rgba(110,196,232,0.16)');
        ctx.fillRect(0, ty + 4, width, 2);
      }
    }

    // 7. Interactive navigation / lens pulse ripples
    if (!isStatic && pulses.length > 0) {
      const pcx = width * 0.5;
      const pcy = height * 0.5;
      const maxSpan = Math.max(width, height) * 0.65;

      for (let i = pulses.length - 1; i >= 0; i--) {
        const pulse = pulses[i];
        const t = (now - pulse.startTs) / pulse.duration;
        if (t >= 1) {
          pulses.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - t, 3);
        const halfW = maxSpan * eased;
        const halfH = Math.min(height * 0.55, maxSpan * 0.62) * eased;
        const alpha = (1 - t) * 0.45;
        ctx.strokeStyle = pulse.accent
          ? hexToRgba(accentHex, alpha, `rgba(220,38,62,${alpha.toFixed(3)})`)
          : hexToRgba(traceHex, alpha, `rgba(110,196,232,${alpha.toFixed(3)})`);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          Math.round(pcx - halfW) + 0.5,
          Math.round(pcy - halfH) + 0.5,
          Math.round(halfW * 2),
          Math.round(halfH * 2),
        );
      }
    }

    // 8. Desktop fine-pointer faint drafting crosshair
    if (isFinePointer && pointerActive && !isStatic) {
      const px = Math.round(pointerX) + 0.5;
      const py = Math.round(pointerY) + 0.5;
      ctx.strokeStyle = hexToRgba(traceHex, 0.1, 'rgba(110,196,232,0.1)');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(accentHex, 0.42, 'rgba(220,38,62,0.42)');
      ctx.strokeRect(Math.round(pointerX) - 5.5, Math.round(pointerY) - 5.5, 11, 11);
    }
  };

  const loop = (now: number): void => {
    if (destroyed || document.hidden || isMotionDisabled()) {
      rafId = 0;
      return;
    }

    const minFrameMs = width < 640 ? 33 : 16;
    if (now - lastDrawTs >= minFrameMs) {
      lastDrawTs = now;
      renderFrame(now, false);
    }
    rafId = window.requestAnimationFrame(loop);
  };

  const syncMotion = (): void => {
    if (destroyed) return;
    sampleThemeVars();
    if (isMotionDisabled()) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pulses.length = 0;
      renderFrame(performance.now(), true);
      if (coordsEl) coordsEl.textContent = DEFAULT_COORDS_TEXT;
      return;
    }

    if (!document.hidden && !rafId) {
      lastDrawTs = 0;
      rafId = window.requestAnimationFrame(loop);
    }
  };

  const triggerPulse = (): void => {
    if (destroyed || isMotionDisabled()) return;
    pulseCount += 1;
    pulses.push({
      startTs: performance.now(),
      duration: 420,
      accent: pulseCount % 2 === 0,
    });
    if (pulses.length > 4) pulses.shift();
    if (!rafId && !document.hidden) {
      rafId = window.requestAnimationFrame(loop);
    }
  };

  const handlePointerMove = (e: PointerEvent): void => {
    if (!isFinePointer || isMotionDisabled()) return;
    const rect = viewportEl.getBoundingClientRect();
    pointerX = e.clientX - rect.left;
    pointerY = e.clientY - rect.top;
    pointerActive = true;
    if (coordsEl) {
      const fx = String(Math.max(0, Math.round(pointerX))).padStart(4, '0');
      const fy = String(Math.max(0, Math.round(pointerY))).padStart(4, '0');
      coordsEl.textContent = `POS ${fx}:${fy} ▪ ${isMaxGlitch ? 'SIGNAL MAX' : 'GLITCHCORE'}`;
    }
  };

  const handlePointerLeave = (): void => {
    pointerActive = false;
    if (coordsEl) coordsEl.textContent = DEFAULT_COORDS_TEXT;
  };

  const handleVisibility = (): void => {
    if (document.hidden) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      syncMotion();
    }
  };

  const ro = new ResizeObserver(() => {
    updateSize();
    if (isMotionDisabled()) {
      renderFrame(performance.now(), true);
    }
  });
  ro.observe(viewportEl);

  updateSize();
  sampleThemeVars();
  if (coordsEl) coordsEl.textContent = DEFAULT_COORDS_TEXT;
  if (isFinePointer) {
    viewportEl.addEventListener('pointermove', handlePointerMove);
    viewportEl.addEventListener('pointerleave', handlePointerLeave);
  }
  document.addEventListener('visibilitychange', handleVisibility);
  syncMotion();

  return {
    syncMotion,
    triggerPulse,
    destroy: () => {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      viewportEl.removeEventListener('pointermove', handlePointerMove);
      viewportEl.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.remove();
    },
  };
}
