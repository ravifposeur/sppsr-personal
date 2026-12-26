// Procedural 4-Channel Dark WebAudio Engine (0 KB assets, seamless, reactive to GLITCH & theme)
// Channels:
//   01 FOG DRONE      — Silent Hill dark minor pad + tape hiss + sub drone
//   02 ECLIPSE STATIC — Broken radio static + slow industrial sub pulse + relay clicks
//   03 PS1 BIOS       — Cold glassy arpeggio + dark feedback echo
//   04 BROKEN BREAK   — Dark lo-bit jungle/breakbeat loop (~145 BPM)

export interface AudioTrack {
  id: 'fog' | 'eclipse' | 'bios' | 'break';
  title: string;
  tag: string;
}

export const AUDIO_TRACKS: readonly AudioTrack[] = [
  { id: 'fog', title: 'FOG DRONE', tag: 'DARK AMBIENT' },
  { id: 'eclipse', title: 'ECLIPSE STATIC', tag: 'RADIO NOISE' },
  { id: 'bios', title: 'PS1 BIOS', tag: 'COLD ARPEGGIO' },
  { id: 'break', title: 'BROKEN BREAK', tag: 'Y2K BREAKBEAT' },
];

export type SfxKind = 'click' | 'hover' | 'paddle' | 'score' | 'fault' | 'eat' | 'gameover';

export interface AudioDeckState {
  enabled: boolean;
  playing: boolean;
  trackIndex: number;
  trackTitle: string;
  trackTag: string;
  loading: boolean;
}

export interface BootAudioHandle {
  ctx: AudioContext;
  startTime: number;
  stop: () => void;
}

export interface AudioDeck {
  setEnabled: (on: boolean) => void;
  play: () => Promise<void>;
  stop: () => void;
  prev: () => Promise<void>;
  next: () => Promise<void>;
  setReactiveContext: (opts: { glitch: 'std' | 'max'; theme: string }) => void;
  getAnalyser: () => AnalyserNode | null;
  getState: () => AudioDeckState;
  playSfx: (kind: SfxKind) => void;
  playBootSequence: () => BootAudioHandle | null;
}

type WebKitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

interface ActiveChannelHandle {
  stop: () => void;
  updateParams: () => void;
}

function getThemePitchFactor(theme: string): number {
  if (theme === 'rust') return 0.94;
  if (theme === 'noir') return 0.89;
  if (theme === 'steel') return 1.03;
  return 1.0; // eclipse
}

function createNoiseBuffer(ctx: AudioContext, seconds = 3, brown = false): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = sr * seconds;
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let last = 0;

  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.1;
    } else {
      data[i] = white * 0.55;
    }
  }
  return buffer;
}

export function createAudioDeck(
  onChange: (state: AudioDeckState) => void,
): AudioDeck {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let analyser: AnalyserNode | null = null;
  let whiteNoiseBuf: AudioBuffer | null = null;
  let brownNoiseBuf: AudioBuffer | null = null;
  let activeChannel: ActiveChannelHandle | null = null;

  let glitchMode: 'std' | 'max' = 'std';
  let activeTheme = 'eclipse';

  const state: AudioDeckState = {
    enabled: false,
    playing: false,
    trackIndex: 0,
    trackTitle: AUDIO_TRACKS[0].title,
    trackTag: AUDIO_TRACKS[0].tag,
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
      masterGain.gain.value = 0.44;

      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      whiteNoiseBuf = createNoiseBuffer(ctx, 3, false);
      brownNoiseBuf = createNoiseBuffer(ctx, 4, true);
    }

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay rejection until user gesture
      });
    }
    return ctx;
  };

  const teardownChannel = (): void => {
    if (!activeChannel) return;
    try {
      activeChannel.stop();
    } catch {
      // Ignore cleanup errors
    }
    activeChannel = null;
  };

  const buildFogDrone = (
    audioCtx: AudioContext,
    dest: AudioNode,
  ): ActiveChannelHandle => {
    const channelGain = audioCtx.createGain();
    channelGain.gain.value = 0.55;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.4;

    const oscs: OscillatorNode[] = [];
    const baseRatios = [1, 1.006, 1.189, 1.498, 0.5]; // minor root + detune + m3 + 5th + sub
    const oscTypes: OscillatorType[] = [
      'sawtooth',
      'sawtooth',
      'triangle',
      'sine',
      'sine',
    ];
    const oscGains = [0.16, 0.14, 0.13, 0.11, 0.28];

    baseRatios.forEach((ratio, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = oscTypes[idx];
      const g = audioCtx.createGain();
      g.gain.value = oscGains[idx];
      osc.connect(g);
      g.connect(filter);
      osc.start();
      oscs.push(osc);
      osc.datasetRatio = ratio;
    });

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const hiss = audioCtx.createBufferSource();
    hiss.buffer = brownNoiseBuf;
    hiss.loop = true;
    const hissFilter = audioCtx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 900;
    hissFilter.Q.value = 0.8;
    const hissGain = audioCtx.createGain();
    hiss.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(channelGain);
    hiss.start();

    filter.connect(channelGain);
    channelGain.connect(dest);

    const updateParams = (): void => {
      const now = audioCtx.currentTime;
      const pitch = 55 * getThemePitchFactor(activeTheme); // A1 dark root
      const isMax = glitchMode === 'max';

      oscs.forEach((osc) => {
        const ratio = osc.datasetRatio ?? 1;
        osc.frequency.setTargetAtTime(pitch * ratio, now, 0.18);
      });
      filter.frequency.setTargetAtTime(isMax ? 620 : 360, now, 0.2);
      hissGain.gain.setTargetAtTime(isMax ? 0.34 : 0.16, now, 0.2);
      lfo.frequency.setTargetAtTime(isMax ? 0.28 : 0.09, now, 0.2);
    };

    updateParams();

    return {
      updateParams,
      stop: () => {
        oscs.forEach((o) => {
          try {
            o.stop();
          } catch {
            // ignore
          }
        });
        try {
          lfo.stop();
        } catch {
          // ignore
        }
        try {
          hiss.stop();
        } catch {
          // ignore
        }
        channelGain.disconnect();
      },
    };
  };

  const buildEclipseStatic = (
    audioCtx: AudioContext,
    dest: AudioNode,
  ): ActiveChannelHandle => {
    const channelGain = audioCtx.createGain();
    channelGain.gain.value = 0.56;
    channelGain.connect(dest);

    const radioSrc = audioCtx.createBufferSource();
    radioSrc.buffer = whiteNoiseBuf;
    radioSrc.loop = true;
    const radioBp = audioCtx.createBiquadFilter();
    radioBp.type = 'bandpass';
    radioBp.Q.value = 3.2;
    const radioGain = audioCtx.createGain();
    radioSrc.connect(radioBp);
    radioBp.connect(radioGain);
    radioGain.connect(channelGain);
    radioSrc.start();

    const sub = audioCtx.createOscillator();
    sub.type = 'triangle';
    const subGain = audioCtx.createGain();
    subGain.gain.value = 0.26;
    sub.connect(subGain);
    subGain.connect(channelGain);
    sub.start();

    const updateParams = (): void => {
      const now = audioCtx.currentTime;
      const isMax = glitchMode === 'max';
      sub.frequency.setTargetAtTime(48 * getThemePitchFactor(activeTheme), now, 0.15);
      radioGain.gain.setTargetAtTime(isMax ? 0.34 : 0.17, now, 0.15);
      radioBp.frequency.setTargetAtTime(isMax ? 1650 : 980, now, 0.15);
    };
    updateParams();

    let step = 0;
    const timer = window.setInterval(() => {
      const now = audioCtx.currentTime;
      const isMax = glitchMode === 'max';
      const pitch = getThemePitchFactor(activeTheme);

      // Sweeping broken radio band
      const targetFreq = (isMax ? 750 : 500) + Math.random() * (isMax ? 2400 : 1200);
      radioBp.frequency.setTargetAtTime(targetFreq, now, 0.08);

      // Slow industrial pulse thump
      if (step % 4 === 0) {
        subGain.gain.cancelScheduledValues(now);
        subGain.gain.setValueAtTime(isMax ? 0.42 : 0.3, now);
        subGain.gain.exponentialRampToValueAtTime(0.08, now + 0.34);
      }

      // Metallic relay click / glitch ping
      if (step % 2 === 1 || (isMax && Math.random() < 0.45)) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = isMax ? 'sawtooth' : 'square';
        const base = (isMax && Math.random() < 0.35 ? 1820 : 640) * pitch;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
        g.gain.setValueAtTime(isMax ? 0.14 : 0.075, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(g);
        g.connect(channelGain);
        osc.start(now);
        osc.stop(now + 0.055);
      }

      step += 1;
    }, 190);

    return {
      updateParams,
      stop: () => {
        window.clearInterval(timer);
        try {
          radioSrc.stop();
        } catch {
          // ignore
        }
        try {
          sub.stop();
        } catch {
          // ignore
        }
        channelGain.disconnect();
      },
    };
  };

  const buildPs1Bios = (
    audioCtx: AudioContext,
    dest: AudioNode,
  ): ActiveChannelHandle => {
    const channelGain = audioCtx.createGain();
    channelGain.gain.value = 0.48;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    // Dark feedback delay echo
    const delay = audioCtx.createDelay(1.0);
    delay.delayTime.value = 0.38;
    const fb = audioCtx.createGain();
    fb.gain.value = 0.44;
    const wet = audioCtx.createGain();
    wet.gain.value = 0.42;

    filter.connect(channelGain);
    filter.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(channelGain);
    channelGain.connect(dest);

    const pad = audioCtx.createOscillator();
    pad.type = 'sine';
    const padGain = audioCtx.createGain();
    padGain.gain.value = 0.14;
    pad.connect(padGain);
    padGain.connect(filter);
    pad.start();

    // Cold minor-add9 arpeggio (Hz ratios relative to D3 ~146.83)
    const notes = [1, 1.189, 1.498, 1.782, 2.245, 1.498, 1.189, 1.335];
    let step = 0;

    const updateParams = (): void => {
      const now = audioCtx.currentTime;
      const isMax = glitchMode === 'max';
      pad.frequency.setTargetAtTime(73.42 * getThemePitchFactor(activeTheme), now, 0.2);
      filter.frequency.setTargetAtTime(isMax ? 2600 : 1550, now, 0.18);
      fb.gain.setTargetAtTime(isMax ? 0.56 : 0.42, now, 0.18);
    };
    updateParams();

    const timer = window.setInterval(() => {
      const now = audioCtx.currentTime;
      const isMax = glitchMode === 'max';
      const pitch = 146.83 * getThemePitchFactor(activeTheme);
      const ratio = notes[step % notes.length];
      const detuneFactor = isMax && Math.random() < 0.22 ? 0.94 : 1;

      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = isMax && step % 3 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(pitch * ratio * detuneFactor, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 0.65);

      step += 1;
    }, 340);

    return {
      updateParams,
      stop: () => {
        window.clearInterval(timer);
        try {
          pad.stop();
        } catch {
          // ignore
        }
        channelGain.disconnect();
      },
    };
  };

  const buildBrokenBreak = (
    audioCtx: AudioContext,
    dest: AudioNode,
  ): ActiveChannelHandle => {
    const channelGain = audioCtx.createGain();
    channelGain.gain.value = 0.54;
    channelGain.connect(dest);

    const bassFilter = audioCtx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 420;
    bassFilter.Q.value = 3.5;
    bassFilter.connect(channelGain);

    const updateParams = (): void => {
      const isMax = glitchMode === 'max';
      bassFilter.frequency.setTargetAtTime(
        isMax ? 780 : 400,
        audioCtx.currentTime,
        0.12,
      );
    };
    updateParams();

    // 16-step dark jungle / breakbeat pattern (~146 BPM -> 102ms per 16th note)
    const kickPat = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    const snarePat = [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0];
    const hatPat = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1];
    const bassNotes = [55, 55, 0, 65.41, 0, 55, 73.42, 0, 55, 0, 49, 0, 55, 0, 65.41, 49];

    let step = 0;

    const triggerKick = (now: number, isMax: boolean): void => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(isMax ? 0.56 : 0.46, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(channelGain);
      osc.start(now);
      osc.stop(now + 0.17);
    };

    const triggerSnare = (now: number, isMax: boolean): void => {
      const src = audioCtx.createBufferSource();
      src.buffer = whiteNoiseBuf;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isMax ? 2400 : 1850;
      bp.Q.value = 1.1;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(isMax ? 0.34 : 0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src.connect(bp);
      bp.connect(g);
      g.connect(channelGain);
      src.start(now);
      src.stop(now + 0.12);
    };

    const triggerHat = (now: number, accent: boolean): void => {
      const src = audioCtx.createBufferSource();
      src.buffer = whiteNoiseBuf;
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6200;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(accent ? 0.08 : 0.045, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      src.connect(hp);
      hp.connect(g);
      g.connect(channelGain);
      src.start(now);
      src.stop(now + 0.036);
    };

    const timer = window.setInterval(() => {
      const now = audioCtx.currentTime;
      const isMax = glitchMode === 'max';
      const idx = step % 16;
      const pitch = getThemePitchFactor(activeTheme);

      if (kickPat[idx] || (isMax && idx === 14 && Math.random() < 0.45)) {
        triggerKick(now, isMax);
      }
      if (snarePat[idx] || (isMax && idx === 15 && Math.random() < 0.5)) {
        triggerSnare(now, isMax);
      }
      if (hatPat[idx]) {
        triggerHat(now, idx % 4 === 0);
      }

      const bFreq = bassNotes[idx];
      if (bFreq > 0) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = isMax ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(bFreq * pitch, now);
        g.gain.setValueAtTime(isMax ? 0.24 : 0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(bassFilter);
        osc.start(now);
        osc.stop(now + 0.17);
      }

      step += 1;
    }, 103);

    return {
      updateParams,
      stop: () => {
        window.clearInterval(timer);
        channelGain.disconnect();
      },
    };
  };

  const stop = (): void => {
    teardownChannel();
    state.playing = false;
    state.loading = false;
    emit();
  };

  const play = async (): Promise<void> => {
    state.enabled = true;
    state.loading = true;
    emit();

    const audioCtx = ensureGraph();
    if (!audioCtx || !masterGain) {
      state.loading = false;
      state.playing = false;
      emit();
      return;
    }

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {
        // Ignore resume errors outside active user gesture
      });
    }

    teardownChannel();
    const id = AUDIO_TRACKS[state.trackIndex].id;
    if (id === 'fog') {
      activeChannel = buildFogDrone(audioCtx, masterGain);
    } else if (id === 'eclipse') {
      activeChannel = buildEclipseStatic(audioCtx, masterGain);
    } else if (id === 'bios') {
      activeChannel = buildPs1Bios(audioCtx, masterGain);
    } else {
      activeChannel = buildBrokenBreak(audioCtx, masterGain);
    }

    state.loading = false;
    state.playing = true;
    emit();
  };

  const stepTrack = async (delta: number): Promise<void> => {
    const len = AUDIO_TRACKS.length;
    state.trackIndex = (state.trackIndex + delta + len) % len;
    state.trackTitle = AUDIO_TRACKS[state.trackIndex].title;
    state.trackTag = AUDIO_TRACKS[state.trackIndex].tag;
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

  const setReactiveContext = (opts: {
    glitch: 'std' | 'max';
    theme: string;
  }): void => {
    glitchMode = opts.glitch;
    activeTheme = opts.theme;
    activeChannel?.updateParams();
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
    } else if (kind === 'hover') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.016);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      osc.start(now);
      osc.stop(now + 0.02);
    } else if (kind === 'paddle') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.036);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.042);
    } else if (kind === 'eat') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.055);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (kind === 'gameover') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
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

  const playBootSequence = (): BootAudioHandle | null => {
    const audioCtx = ensureGraph();
    if (!audioCtx || !masterGain) return null;

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {
        // Ignore resume rejection
      });
    }

    const t0 = audioCtx.currentTime + 0.03;
    const bootBus = audioCtx.createGain();
    bootBus.gain.setValueAtTime(0.88, t0);
    bootBus.connect(masterGain);

    const stoppables: AudioScheduledSourceNode[] = [];
    const register = <T extends AudioScheduledSourceNode>(node: T): T => {
      stoppables.push(node);
      return node;
    };

    // Dark feedback delay for cavernous PS2 BIOS / Silent Hill space
    const delay = audioCtx.createDelay(1.0);
    delay.delayTime.value = 0.29;
    const delayFb = audioCtx.createGain();
    delayFb.gain.value = 0.42;
    const delayWet = audioCtx.createGain();
    delayWet.gain.value = 0.36;
    delay.connect(delayFb);
    delayFb.connect(delay);
    delay.connect(delayWet);
    delayWet.connect(bootBus);

    // ------------------------------------------------------------------
    // 0.00s - 0.35s: CRT POWER-ON DEGAUSS THUMP + DISC SPIN WHIR
    // ------------------------------------------------------------------
    const thump = register(audioCtx.createOscillator());
    const thumpGain = audioCtx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(108, t0);
    thump.frequency.exponentialRampToValueAtTime(28, t0 + 0.32);
    thumpGain.gain.setValueAtTime(0.001, t0);
    thumpGain.gain.linearRampToValueAtTime(0.45, t0 + 0.015);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
    thump.connect(thumpGain);
    thumpGain.connect(bootBus);
    thump.start(t0);
    thump.stop(t0 + 0.38);

    // Faint high CRT flyback whine
    const whine = register(audioCtx.createOscillator());
    const whineGain = audioCtx.createGain();
    whine.type = 'sine';
    whine.frequency.setValueAtTime(9800, t0);
    whine.frequency.exponentialRampToValueAtTime(7400, t0 + 0.34);
    whineGain.gain.setValueAtTime(0.0005, t0);
    whineGain.gain.linearRampToValueAtTime(0.018, t0 + 0.06);
    whineGain.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.36);
    whine.connect(whineGain);
    whineGain.connect(bootBus);
    whine.start(t0);
    whine.stop(t0 + 0.38);

    if (whiteNoiseBuf) {
      const whir = register(audioCtx.createBufferSource());
      whir.buffer = whiteNoiseBuf;
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, t0);
      bp.frequency.exponentialRampToValueAtTime(2400, t0 + 0.34);
      bp.Q.value = 5;
      const wg = audioCtx.createGain();
      wg.gain.setValueAtTime(0.001, t0);
      wg.gain.linearRampToValueAtTime(0.14, t0 + 0.08);
      wg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      whir.connect(bp);
      bp.connect(wg);
      wg.connect(bootBus);
      whir.start(t0);
      whir.stop(t0 + 0.38);
    }

    // ------------------------------------------------------------------
    // 0.35s - 1.15s: DARK PS2 MONOLITH SWELL (D minor-9th dark sweep)
    // ------------------------------------------------------------------
    const swellFilter = audioCtx.createBiquadFilter();
    swellFilter.type = 'lowpass';
    swellFilter.Q.value = 3.2;
    swellFilter.frequency.setValueAtTime(160, t0 + 0.34);
    swellFilter.frequency.exponentialRampToValueAtTime(2400, t0 + 1.14);

    const swellGain = audioCtx.createGain();
    swellGain.gain.setValueAtTime(0.001, t0 + 0.34);
    swellGain.gain.linearRampToValueAtTime(0.28, t0 + 1.08);
    swellGain.gain.exponentialRampToValueAtTime(0.002, t0 + 1.2);
    swellFilter.connect(swellGain);
    swellGain.connect(bootBus);
    swellGain.connect(delay);

    const swellFreqs = [73.42, 110.0, 146.83, 174.61, 220.0, 329.63];
    swellFreqs.forEach((f, idx) => {
      const o = register(audioCtx.createOscillator());
      o.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f * (idx === 0 ? 1 : 0.996 + idx * 0.002), t0 + 0.34);
      o.frequency.linearRampToValueAtTime(f * 1.01, t0 + 1.14);
      o.connect(swellFilter);
      o.start(t0 + 0.34);
      o.stop(t0 + 1.22);
    });

    // ------------------------------------------------------------------
    // 0.42s & 0.78s: SYNCED GLITCH MICRO-CONVULSIONS (STUTTER & SCRAPE)
    // ------------------------------------------------------------------
    const triggerGlitchHit = (
      offsetSec: number,
      durSec: number,
      bpFreq: number,
      toneFreq: number,
      gainAmp: number,
    ): void => {
      if (whiteNoiseBuf) {
        const src = register(audioCtx.createBufferSource());
        src.buffer = whiteNoiseBuf;
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(bpFreq, t0 + offsetSec);
        bp.Q.value = 2.4;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.001, t0 + offsetSec);
        g.gain.linearRampToValueAtTime(gainAmp, t0 + offsetSec + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + offsetSec + durSec);
        src.connect(bp);
        bp.connect(g);
        g.connect(bootBus);
        src.start(t0 + offsetSec);
        src.stop(t0 + offsetSec + durSec + 0.02);
      }

      const o = register(audioCtx.createOscillator());
      const og = audioCtx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(toneFreq, t0 + offsetSec);
      o.frequency.exponentialRampToValueAtTime(toneFreq * 0.42, t0 + offsetSec + durSec);
      og.gain.setValueAtTime(0.001, t0 + offsetSec);
      og.gain.linearRampToValueAtTime(gainAmp * 0.55, t0 + offsetSec + 0.008);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + offsetSec + durSec);
      o.connect(og);
      og.connect(bootBus);
      og.connect(delay);
      o.start(t0 + offsetSec);
      o.stop(t0 + offsetSec + durSec + 0.02);
    };

    triggerGlitchHit(0.42, 0.13, 2800, 920, 0.24);
    triggerGlitchHit(0.78, 0.15, 1450, 310, 0.3);

    // ------------------------------------------------------------------
    // 1.18s - 1.56s: SILENT HILL RADIO GLITCH DROP / PS2 RED-SCREEN SHOCK
    // ------------------------------------------------------------------
    const dropSub = register(audioCtx.createOscillator());
    const dropSubGain = audioCtx.createGain();
    dropSub.type = 'sawtooth';
    dropSub.frequency.setValueAtTime(92, t0 + 1.18);
    dropSub.frequency.exponentialRampToValueAtTime(30, t0 + 1.56);
    const dropLp = audioCtx.createBiquadFilter();
    dropLp.type = 'lowpass';
    dropLp.frequency.setValueAtTime(340, t0 + 1.18);
    dropSubGain.gain.setValueAtTime(0.001, t0 + 1.17);
    dropSubGain.gain.linearRampToValueAtTime(0.46, t0 + 1.19);
    dropSubGain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.62);
    dropSub.connect(dropLp);
    dropLp.connect(dropSubGain);
    dropSubGain.connect(bootBus);
    dropSub.start(t0 + 1.17);
    dropSub.stop(t0 + 1.64);

    // Dissonant metallic screech / tritone tear
    [415.3, 587.33, 622.25, 830.6].forEach((f, idx) => {
      const s = register(audioCtx.createOscillator());
      const sg = audioCtx.createGain();
      s.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      s.frequency.setValueAtTime(f, t0 + 1.18);
      s.frequency.linearRampToValueAtTime(f * (idx % 2 === 0 ? 0.86 : 1.07), t0 + 1.54);
      sg.gain.setValueAtTime(0.001, t0 + 1.18);
      sg.gain.linearRampToValueAtTime(0.068, t0 + 1.2);
      sg.gain.exponentialRampToValueAtTime(0.001, t0 + 1.56);
      s.connect(sg);
      sg.connect(bootBus);
      sg.connect(delay);
      s.start(t0 + 1.18);
      s.stop(t0 + 1.58);
    });

    // Harsh radio static burst synced to screen tear
    if (whiteNoiseBuf) {
      const burst = register(audioCtx.createBufferSource());
      burst.buffer = whiteNoiseBuf;
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2100, t0 + 1.18);
      hp.Q.value = 1.2;
      const bg = audioCtx.createGain();
      bg.gain.setValueAtTime(0.001, t0 + 1.17);
      bg.gain.linearRampToValueAtTime(0.42, t0 + 1.19);
      bg.gain.setValueAtTime(0.32, t0 + 1.38);
      bg.gain.exponentialRampToValueAtTime(0.001, t0 + 1.58);
      burst.connect(hp);
      hp.connect(bg);
      bg.connect(bootBus);
      burst.start(t0 + 1.17);
      burst.stop(t0 + 1.6);
    }

    // ------------------------------------------------------------------
    // 1.56s - 2.45s: HOLLOW RESOLUTION CHIME + AFTERSHOCK GLITCH TICKS
    // ------------------------------------------------------------------
    const bellNotes = [
      { f: 293.66, t: 1.56, dur: 1.2, amp: 0.16 }, // D4
      { f: 349.23, t: 1.64, dur: 1.15, amp: 0.13 }, // F4
      { f: 440.0, t: 1.74, dur: 1.1, amp: 0.12 }, // A4
      { f: 329.63, t: 1.88, dur: 1.05, amp: 0.11 }, // E4
    ];
    bellNotes.forEach(({ f, t, dur, amp }) => {
      const b = register(audioCtx.createOscillator());
      const bg = audioCtx.createGain();
      b.type = 'triangle';
      b.frequency.setValueAtTime(f, t0 + t);
      bg.gain.setValueAtTime(0.001, t0 + t);
      bg.gain.linearRampToValueAtTime(amp, t0 + t + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.001, t0 + t + dur);
      b.connect(bg);
      bg.connect(bootBus);
      bg.connect(delay);
      b.start(t0 + t);
      b.stop(t0 + t + dur + 0.04);
    });

    // Two sharp post-drop static aftershocks synced to logo glitch snaps
    triggerGlitchHit(1.74, 0.09, 3200, 1280, 0.2);
    triggerGlitchHit(2.04, 0.1, 1850, 520, 0.22);

    // Low hollow sustain drone under logo & mode selector
    const drone = register(audioCtx.createOscillator());
    const droneGain = audioCtx.createGain();
    drone.type = 'sine';
    drone.frequency.setValueAtTime(73.42, t0 + 1.56);
    droneGain.gain.setValueAtTime(0.001, t0 + 1.56);
    droneGain.gain.linearRampToValueAtTime(0.2, t0 + 1.82);
    droneGain.gain.exponentialRampToValueAtTime(0.001, t0 + 3.5);
    drone.connect(droneGain);
    droneGain.connect(bootBus);
    drone.start(t0 + 1.56);
    drone.stop(t0 + 3.55);

    // ------------------------------------------------------------------
    // 2.42s - 2.85s: PS2 MEMORY CARD READY 2-NOTE CHIME
    // ------------------------------------------------------------------
    [
      { f: 587.33, t: 2.42 },
      { f: 880.0, t: 2.54 },
    ].forEach(({ f, t }) => {
      const c = register(audioCtx.createOscillator());
      const cg = audioCtx.createGain();
      c.type = 'sine';
      c.frequency.setValueAtTime(f, t0 + t);
      cg.gain.setValueAtTime(0.001, t0 + t);
      cg.gain.linearRampToValueAtTime(0.13, t0 + t + 0.015);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + t + 0.45);
      c.connect(cg);
      cg.connect(bootBus);
      cg.connect(delay);
      c.start(t0 + t);
      c.stop(t0 + t + 0.48);
    });

    let stopped = false;
    return {
      ctx: audioCtx,
      startTime: t0,
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = audioCtx.currentTime;
        try {
          bootBus.gain.cancelScheduledValues(now);
          bootBus.gain.setTargetAtTime(0.0001, now, 0.04);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          stoppables.forEach((node) => {
            try {
              node.stop();
            } catch {
              // ignore
            }
          });
          try {
            bootBus.disconnect();
          } catch {
            // ignore
          }
        }, 120);
      },
    };
  };

  return {
    setEnabled,
    play,
    stop,
    prev: () => stepTrack(-1),
    next: () => stepTrack(1),
    setReactiveContext,
    getAnalyser: () => analyser,
    getState: () => ({ ...state }),
    playSfx,
    playBootSequence,
  };
}

// Type augmentation for storing detune ratio cleanly on OscillatorNode
declare global {
  interface OscillatorNode {
    datasetRatio?: number;
  }
}
