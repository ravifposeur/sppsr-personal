// Dual-Mode Oscilloscope (156x38 CRT viewport)
// - AUDIO: ON + playing -> live WebAudio AnalyserNode waveform
// - AUDIO: OFF / idle    -> /api/health RTT heartbeat (every 4000ms) or client frame-pacing fallback
// - Supports SPIKE fault injection (150ms orange jolt + scanline glitch -> RECOVERED 140ms)

import { probeHealth } from '../api/client';

export interface OscilloscopeOptions {
  canvas: HTMLCanvasElement;
  statusEl: HTMLElement;
  wellEl: HTMLElement;
  getAudioState: () => {
    enabled: boolean;
    playing: boolean;
    analyser: AnalyserNode | null;
  };
  onFaultSfx: () => void;
  initiallyActive?: boolean;
}

export interface Oscilloscope {
  setActive: (active: boolean) => void;
  triggerFault: () => void;
  triggerPaddleSpike: () => void;
  destroy: () => void;
}

const SCOPE_W = 156;
const SCOPE_H = 38;
const HEALTH_POLL_MS = 4000;

export function createOscilloscope(opts: OscilloscopeOptions): Oscilloscope {
  const { canvas, statusEl, wellEl, getAudioState, onFaultSfx } = opts;
  canvas.width = SCOPE_W;
  canvas.height = SCOPE_H;

  const ctx = canvas.getContext('2d');
  let timeData = new Uint8Array(new ArrayBuffer(256));

  let rafId = 0;
  let lastFrameTs = performance.now();
  let avgFrameMs = 16.7;
  let phase = 0;

  let apiRttMs: number | null = null;
  let lastHealthPoll = 0;
  let healthInFlight = false;

  let faultUntil = 0;
  let recoverUntil = 0;
  let impulseUntil = 0;
  let glitchTimer: number | null = null;
  let lastStatusText = '';
  let active = Boolean(opts.initiallyActive);
  let destroyed = false;

  const setStatus = (next: string): void => {
    if (next === lastStatusText) return;
    lastStatusText = next;
    statusEl.textContent = next;
  };

  const pollHealth = async (): Promise<void> => {
    if (healthInFlight || destroyed) return;
    healthInFlight = true;
    try {
      const result = await probeHealth();
      apiRttMs = result.ok ? result.rttMs : null;
    } finally {
      healthInFlight = false;
    }
  };

  const triggerFault = (): void => {
    const now = performance.now();
    faultUntil = now + 150;
    recoverUntil = now + 1950;
    wellEl.classList.remove('is-glitching');
    void wellEl.offsetWidth;
    wellEl.classList.add('is-glitching');

    if (glitchTimer !== null) {
      window.clearTimeout(glitchTimer);
    }
    glitchTimer = window.setTimeout(() => {
      wellEl.classList.remove('is-glitching');
      glitchTimer = null;
    }, 155);

    onFaultSfx();
  };

  const triggerPaddleSpike = (): void => {
    impulseUntil = performance.now() + 110;
  };

  const drawFrame = (now: number): void => {
    if (destroyed) return;

    const dt = Math.min(60, Math.max(1, now - lastFrameTs));
    lastFrameTs = now;
    avgFrameMs = avgFrameMs * 0.9 + dt * 0.1;
    phase += dt * 0.0052;

    const audio = getAudioState();
    const isAudioLive = Boolean(audio.enabled && audio.playing && audio.analyser);

    if (!isAudioLive && now - lastHealthPoll >= HEALTH_POLL_MS) {
      lastHealthPoll = now;
      void pollHealth();
    }

    const inFault = now < faultUntil;
    const inImpulse = now < impulseUntil;
    const inRecovery = !inFault && now < recoverUntil;

    if (inFault) {
      setStatus('FAULT INJECTED');
    } else if (inRecovery) {
      setStatus('RECOVERED 140ms');
    } else if (isAudioLive) {
      setStatus('AUDIO LIVE ▪ 44.1K');
    } else if (apiRttMs !== null) {
      setStatus(`RTT ${apiRttMs}ms ▪ OK`);
    } else {
      setStatus(`PACE ${Math.round(avgFrameMs)}ms ▪ OK`);
    }

    if (!ctx) {
      rafId = window.requestAnimationFrame(drawFrame);
      return;
    }

    // Recessed CRT dark phosphor cavity
    ctx.fillStyle = '#080e14';
    ctx.fillRect(0, 0, SCOPE_W, SCOPE_H);

    // Subtle steel graticule lines
    ctx.fillStyle = 'rgba(95, 130, 163, 0.16)';
    ctx.fillRect(0, Math.floor(SCOPE_H / 2), SCOPE_W, 1);
    for (let gx = 19; gx < SCOPE_W; gx += 20) {
      ctx.fillRect(gx, 0, 1, SCOPE_H);
    }

    const traceColor = inFault || inImpulse ? '#ff6433' : '#6fc3ff';
    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();

    const midY = SCOPE_H * 0.5;

    if (isAudioLive && audio.analyser) {
      if (timeData.length !== audio.analyser.fftSize) {
        timeData = new Uint8Array(new ArrayBuffer(audio.analyser.fftSize));
      }
      audio.analyser.getByteTimeDomainData(timeData);
      const len = timeData.length;

      for (let x = 0; x < SCOPE_W; x++) {
        const sampleIdx = Math.min(len - 1, Math.floor((x / SCOPE_W) * len));
        const normalized = (timeData[sampleIdx] - 128) / 128;
        const jolt = inFault
          ? Math.sin(x * 0.9 + now * 0.25) * 11
          : inImpulse
            ? Math.sin(x * 0.55 + now * 0.15) * 5
            : 0;
        const y = Math.max(2, Math.min(SCOPE_H - 2, midY + normalized * 14 + jolt));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    } else {
      // Scrolling ECG-like heartbeat telemetry waveform
      for (let x = 0; x < SCOPE_W; x++) {
        const u = ((x / SCOPE_W) * 2.2 + phase) % 1;
        let signal = Math.sin(u * Math.PI * 2) * 1.1;

        // Sharp P-Q-R-S telemetry pulse around u = 0.24
        if (u > 0.19 && u < 0.29) {
          const k = (u - 0.19) / 0.1;
          if (k < 0.28) signal -= k * 14;
          else if (k < 0.52) signal += (k - 0.28) * 52;
          else if (k < 0.78) signal -= (k - 0.52) * 44 - 12.5;
          else signal += (k - 0.78) * 12 - 1;
        }

        if (inFault) {
          signal += Math.sin(x * 0.85 + now * 0.3) * 12;
        } else if (inImpulse) {
          signal += Math.sin(x * 0.6 + now * 0.18) * 6.5;
        }

        const y = Math.max(2, Math.min(SCOPE_H - 2, midY - signal));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }

    ctx.stroke();

    // Subtle 1px horizontal CRT scanlines
    ctx.fillStyle = 'rgba(4, 8, 12, 0.32)';
    for (let sy = 1; sy < SCOPE_H; sy += 2) {
      ctx.fillRect(0, sy, SCOPE_W, 1);
    }

    rafId = window.requestAnimationFrame(drawFrame);
  };

  const syncLoop = (): void => {
    if (destroyed) return;
    if (active && !document.hidden) {
      if (!rafId) {
        lastFrameTs = performance.now();
        void pollHealth();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    } else if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const handleVisibility = (): void => {
    syncLoop();
  };

  document.addEventListener('visibilitychange', handleVisibility);
  if (active) {
    syncLoop();
  }

  return {
    setActive: (nextActive: boolean) => {
      active = nextActive;
      syncLoop();
    },
    triggerFault,
    triggerPaddleSpike,
    destroy: () => {
      destroyed = true;
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (glitchTimer !== null) window.clearTimeout(glitchTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    },
  };
}
