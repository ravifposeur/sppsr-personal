// WebAudio Mini Audio Deck + Mechanical SFX Synthesizer
// Routes all loops and UI SFX through a shared master GainNode -> AnalyserNode -> destination.

export interface AudioTrack {
  url: string;
  title: string;
}

export const AUDIO_TRACKS: readonly AudioTrack[] = [
  { url: '/audio/04-midnight-8bit-lofi.mp3', title: 'MIDNIGHT 8BIT LOFI' },
  { url: '/audio/01-night-bus.mp3', title: 'NIGHT BUS 2001' },
  { url: '/audio/02-wal-pulse.mp3', title: 'WAL PULSE 120' },
  { url: '/audio/03-rain-grid.mp3', title: 'RAIN GRID DUB' },
];

export type SfxKind = 'click' | 'paddle' | 'score' | 'fault';

export interface AudioDeckState {
  enabled: boolean;
  playing: boolean;
  trackIndex: number;
  trackTitle: string;
  loading: boolean;
}

export interface AudioDeck {
  setEnabled: (on: boolean) => void;
  play: () => Promise<void>;
  stop: () => void;
  prev: () => Promise<void>;
  next: () => Promise<void>;
  getAnalyser: () => AnalyserNode | null;
  getState: () => AudioDeckState;
  playSfx: (kind: SfxKind) => void;
}

type WebKitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function createFallbackLoopBuffer(ctx: AudioContext, trackIndex: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 4;
  const len = sr * dur;
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  const baseHz = trackIndex === 0 ? 73.42 : trackIndex === 1 ? 65.41 : 82.41;

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.5 * t);
    const tone =
      Math.sin(2 * Math.PI * baseHz * t) * 0.45 +
      Math.sin(2 * Math.PI * (baseHz * 1.5) * t) * 0.22 +
      Math.sin(2 * Math.PI * (baseHz * 2.25) * t) * 0.14;
    data[i] = tone * lfo * 0.45;
  }
  return buf;
}

export function createAudioDeck(
  onChange: (state: AudioDeckState) => void,
): AudioDeck {
  const bufferCache = new Map<number, AudioBuffer>();

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let analyser: AnalyserNode | null = null;
  let activeSource: AudioBufferSourceNode | null = null;
  let playToken = 0;

  const state: AudioDeckState = {
    enabled: false,
    playing: false,
    trackIndex: 0,
    trackTitle: AUDIO_TRACKS[0].title,
    loading: false,
  };

  const emit = (): void => {
    onChange({ ...state });
  };

  const ensureGraph = (): AudioContext | null => {
    if (!ctx) {
      const Ctor =
        window.AudioContext ?? (window as WebKitWindow).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.42;

      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay rejection until next user gesture
      });
    }
    return ctx;
  };

  const teardownSource = (): void => {
    if (!activeSource) return;
    try {
      activeSource.stop();
    } catch {
      // Ignore already-stopped source
    }
    try {
      activeSource.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    activeSource = null;
  };

  const loadTrackBuffer = async (
    audioCtx: AudioContext,
    index: number,
  ): Promise<AudioBuffer> => {
    const cached = bufferCache.get(index);
    if (cached) return cached;

    try {
      const res = await fetch(AUDIO_TRACKS[index].url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const raw = await res.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(raw);
      bufferCache.set(index, decoded);
      return decoded;
    } catch {
      const fallback = createFallbackLoopBuffer(audioCtx, index);
      bufferCache.set(index, fallback);
      return fallback;
    }
  };

  const stop = (): void => {
    playToken += 1;
    teardownSource();
    state.playing = false;
    state.loading = false;
    emit();
  };

  const play = async (): Promise<void> => {
    const token = ++playToken;
    if (!state.enabled) {
      state.enabled = true;
    }
    state.loading = true;
    emit();

    const audioCtx = ensureGraph();
    if (!audioCtx || !masterGain) {
      if (token === playToken) {
        state.loading = false;
        state.playing = false;
        emit();
      }
      return;
    }

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {
        // Ignore resume errors outside active user gesture
      });
    }

    const buffer = await loadTrackBuffer(audioCtx, state.trackIndex);
    if (token !== playToken || !state.enabled) {
      if (token === playToken) {
        state.loading = false;
        emit();
      }
      return;
    }

    teardownSource();
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(masterGain);
    source.start(0);
    activeSource = source;

    state.loading = false;
    state.playing = true;
    emit();
  };

  const stepTrack = async (delta: number): Promise<void> => {
    const len = AUDIO_TRACKS.length;
    state.trackIndex = (state.trackIndex + delta + len) % len;
    state.trackTitle = AUDIO_TRACKS[state.trackIndex].title;
    await play();
  };

  const setEnabled = (on: boolean): void => {
    if (!on) {
      state.enabled = false;
      stop();
      return;
    }

    state.enabled = true;
    emit();
    if (!state.playing) {
      void play();
    }
  };

  const playSfx = (kind: SfxKind): void => {
    if (!state.enabled) return;
    const audioCtx = ensureGraph();
    if (!audioCtx || !masterGain) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(masterGain);

    if (kind === 'click') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1050, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.028);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.start(now);
      osc.stop(now + 0.032);
    } else if (kind === 'paddle') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.036);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.042);
    } else if (kind === 'score') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.045);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.start(now);
      osc.stop(now + 0.1);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  };

  return {
    setEnabled,
    play,
    stop,
    prev: () => stepTrack(-1),
    next: () => stepTrack(1),
    getAnalyser: () => analyser,
    getState: () => ({ ...state }),
    playSfx,
  };
}
