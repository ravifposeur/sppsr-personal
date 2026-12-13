import type { Entry } from '../api/client';
import type { AudioDeck, AudioDeckState } from '../engine/audio-deck';
import { createPongGame } from '../engine/pong';
import { createOscilloscope } from '../engine/scope';

export interface OverhangOptions {
  featuredMisc: Entry[];
  audioDeck: AudioDeck;
  onOpenArticle: (slug: string) => void;
  onGameToggle: (open: boolean) => void;
}

export interface OverhangController {
  setGameOpen: (open: boolean) => void;
  syncAudioUi: (state: AudioDeckState) => void;
  triggerPaddleSpike: () => void;
  destroy: () => void;
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function mountOverhangModule(
  host: HTMLElement,
  opts: OverhangOptions,
): OverhangController {
  const { featuredMisc, audioDeck, onOpenArticle, onGameToggle } = opts;

  let miscIndex = 0;
  let gameOpen = false;
  let minimized = false;

  const getActiveMisc = (): Entry | null =>
    featuredMisc.length > 0 ? featuredMisc[miscIndex % featuredMisc.length] : null;

  const initialMisc = getActiveMisc();
  const initialAudio = audioDeck.getState();

  host.innerHTML = `
    <div
      class="overhang-module"
      id="overhang-module"
      data-game="closed"
      data-minimized="false"
      role="region"
      aria-label="Feature Deck, Audio Player & Oscilloscope"
    >
      <div class="overhang-cut">
        <div class="overhang-shell">
          <div class="overhang-core">
            <div class="overhang-bar">
              <button
                type="button"
                class="overhang-spotlight"
                id="btn-misc-spotlight"
                title="Open featured [MISC] dispatch"
              >
                <span class="overhang-spotlight__tag hud-pixel">[MISC]</span>
                <span class="overhang-spotlight__title" id="misc-spotlight-title">
                  ${initialMisc ? escapeText(initialMisc.title.toUpperCase()) : 'FIELD DISPATCH STANDBY'}
                </span>
              </button>

              <div class="overhang-bar__louvers louver-notches" aria-hidden="true"></div>

              <button
                type="button"
                class="overhang-bar__btn hud-pixel"
                id="btn-overhang-game"
                data-active="false"
                aria-pressed="false"
                title="Toggle PONG.EXE"
              >
                [GAME]
              </button>

              <button
                type="button"
                class="overhang-bar__btn overhang-bar__close hud-pixel"
                id="btn-overhang-min"
                aria-label="Minimize feature overhang"
                title="Minimize deck"
              >
                X
              </button>
            </div>

            <div class="overhang-pong" id="overhang-pong">
              <div class="pong-hud steel-plate bevel-machined hud-pixel">
                <span class="pong-hud__score" id="pong-score">
                  USR 00 ▪ PONG.EXE ▪ CPU 00
                </span>
                <div class="pong-hud__right">
                  <span class="pong-hint-desktop">MOUSE / ↑↓</span>
                  <span class="pong-hint-mobile">DRAG / ▲▼</span>
                  <button type="button" class="pong-reset-btn hud-pixel" id="btn-pong-reset">
                    [RST]
                  </button>
                </div>
              </div>
              <div class="pong-well bevel-recessed">
                <canvas class="pong-canvas" id="pong-canvas" width="280" height="170"></canvas>
              </div>
              <div class="pong-touch-controls" aria-label="Mobile paddle controls">
                <button type="button" class="pong-touch-btn hud-pixel" id="btn-pong-up">
                  ▲ UP
                </button>
                <span class="pong-touch-hint hud-pixel">SLIDE ARENA OR HOLD</span>
                <button type="button" class="pong-touch-btn hud-pixel" id="btn-pong-down">
                  ▼ DN
                </button>
              </div>
            </div>

            <div class="overhang-deck">
              <div class="audio-deck-pane">
                <div class="audio-controls-row">
                  <button
                    type="button"
                    class="deck-btn hud-pixel"
                    id="btn-deck-prev"
                    aria-label="Previous audio loop"
                    title="Previous loop"
                  >
                    |&lt;
                  </button>
                  <button
                    type="button"
                    class="deck-btn hud-pixel"
                    id="btn-deck-play"
                    data-active="${initialAudio.playing}"
                    aria-label="Play audio loop"
                    title="Play audio loop"
                  >
                    |&gt;
                  </button>
                  <button
                    type="button"
                    class="deck-btn hud-pixel"
                    id="btn-deck-stop"
                    aria-label="Stop audio loop"
                    title="Stop audio loop"
                  >
                    []
                  </button>
                  <span
                    class="audio-state-pill hud-pixel"
                    id="deck-state-pill"
                    data-live="${initialAudio.playing}"
                  >
                    ${initialAudio.playing ? 'PLAY' : 'IDLE'}
                  </span>
                </div>

                <div class="track-ticker-well bevel-recessed">
                  <span class="track-ticker-text hud-pixel" id="deck-track-title">
                    01 ▪ ${escapeText(initialAudio.trackTitle)}
                  </span>
                  <button
                    type="button"
                    class="misc-cycle-btn hud-pixel"
                    id="btn-misc-next"
                    title="Next [MISC] dispatch"
                  >
                    »
                  </button>
                </div>
              </div>

              <div class="scope-pane">
                <div class="scope-well bevel-recessed" id="scope-well">
                  <canvas class="scope-canvas" id="scope-canvas" width="156" height="38"></canvas>
                </div>
                <div class="scope-footer">
                  <button
                    type="button"
                    class="spike-btn hud-pixel"
                    id="btn-scope-spike"
                    title="Inject 150ms telemetry fault"
                  >
                    SPIKE
                  </button>
                  <span class="scope-status hud-pixel" id="scope-status">
                    PACE 16ms ▪ OK
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="overhang-minimized">
        <span class="overhang-minimized__label hud-pixel">▪ FEATURE DECK</span>
        <button type="button" class="deck-btn hud-pixel" id="btn-overhang-restore">
          [OPEN]
        </button>
        <button type="button" class="deck-btn hud-pixel" id="btn-overhang-restore-game">
          [GAME]
        </button>
      </div>
    </div>
  `;

  const moduleEl = host.querySelector<HTMLElement>('#overhang-module')!;
  const pongContainerEl = host.querySelector<HTMLElement>('#overhang-pong')!;
  const pongCanvas = host.querySelector<HTMLCanvasElement>('#pong-canvas')!;
  const pongScoreEl = host.querySelector<HTMLElement>('#pong-score')!;
  const overhangGameBtn = host.querySelector<HTMLButtonElement>('#btn-overhang-game')!;
  const miscTitleEl = host.querySelector<HTMLElement>('#misc-spotlight-title')!;
  const deckPlayBtn = host.querySelector<HTMLButtonElement>('#btn-deck-play')!;
  const deckStatePill = host.querySelector<HTMLElement>('#deck-state-pill')!;
  const deckTrackTitle = host.querySelector<HTMLElement>('#deck-track-title')!;
  const scopeCanvas = host.querySelector<HTMLCanvasElement>('#scope-canvas')!;
  const scopeWell = host.querySelector<HTMLElement>('#scope-well')!;
  const scopeStatus = host.querySelector<HTMLElement>('#scope-status')!;

  const scope = createOscilloscope({
    canvas: scopeCanvas,
    statusEl: scopeStatus,
    wellEl: scopeWell,
    getAudioState: () => {
      const s = audioDeck.getState();
      return {
        enabled: s.enabled,
        playing: s.playing,
        analyser: audioDeck.getAnalyser(),
      };
    },
    onFaultSfx: () => audioDeck.playSfx('fault'),
  });

  const pong = createPongGame({
    canvas: pongCanvas,
    onScore: (user, cpu) => {
      pongScoreEl.textContent = `USR ${String(user).padStart(2, '0')} ▪ PONG.EXE ▪ CPU ${String(cpu).padStart(2, '0')}`;
      audioDeck.playSfx('score');
    },
    onPaddleHit: () => {
      audioDeck.playSfx('paddle');
      scope.triggerPaddleSpike();
    },
  });

  const setMinimized = (nextMin: boolean): void => {
    minimized = nextMin;
    moduleEl.dataset.minimized = String(nextMin);
    if (nextMin && gameOpen) {
      gameOpen = false;
      moduleEl.dataset.game = 'closed';
      overhangGameBtn.dataset.active = 'false';
      overhangGameBtn.setAttribute('aria-pressed', 'false');
      pong.stop();
      onGameToggle(false);
    }
  };

  const setGameOpen = (open: boolean): void => {
    if (open && minimized) {
      minimized = false;
      moduleEl.dataset.minimized = 'false';
    }
    gameOpen = open;
    moduleEl.dataset.game = open ? 'open' : 'closed';
    overhangGameBtn.dataset.active = String(open);
    overhangGameBtn.setAttribute('aria-pressed', String(open));

    if (open) {
      pongContainerEl.classList.remove('wipe-in-stepped');
      void pongContainerEl.offsetWidth;
      pongContainerEl.classList.add('wipe-in-stepped');
      pong.start();
      if (typeof window !== 'undefined' && window.innerWidth <= 860) {
        window.requestAnimationFrame(() => {
          pongContainerEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    } else {
      pong.stop();
    }
  };

  const syncAudioUi = (s: AudioDeckState): void => {
    deckPlayBtn.dataset.active = String(s.playing);
    deckStatePill.dataset.live = String(s.playing);
    deckStatePill.textContent = s.loading
      ? 'LOAD'
      : s.playing
        ? 'PLAY'
        : s.enabled
          ? 'ARMED'
          : 'IDLE';
    const num = String(s.trackIndex + 1).padStart(2, '0');
    deckTrackTitle.textContent = `${num} ▪ ${s.trackTitle}`;
  };

  const cycleMisc = (): void => {
    if (featuredMisc.length === 0) return;
    miscIndex = (miscIndex + 1) % featuredMisc.length;
    const item = getActiveMisc();
    if (item) {
      miscTitleEl.textContent = item.title.toUpperCase();
    }
  };

  const bindHoldButton = (
    btn: HTMLButtonElement | null,
    setMove: (active: boolean) => void,
  ): void => {
    if (!btn) return;
    const stopMove = (): void => {
      btn.dataset.active = 'false';
      setMove(false);
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
      btn.dataset.active = 'true';
      setMove(true);
    });
    btn.addEventListener('pointerup', stopMove);
    btn.addEventListener('pointercancel', stopMove);
    btn.addEventListener('lostpointercapture', stopMove);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  };

  bindHoldButton(
    host.querySelector<HTMLButtonElement>('#btn-pong-up'),
    (active) => pong.setMoveUp(active),
  );
  bindHoldButton(
    host.querySelector<HTMLButtonElement>('#btn-pong-down'),
    (active) => pong.setMoveDown(active),
  );

  const rotateTimer =
    featuredMisc.length > 1 ? window.setInterval(cycleMisc, 8000) : null;

  host.querySelector('#btn-misc-spotlight')?.addEventListener('click', () => {
    const item = getActiveMisc();
    if (!item) return;
    audioDeck.playSfx('click');
    onOpenArticle(item.slug);
  });

  host.querySelector('#btn-misc-next')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    cycleMisc();
  });

  overhangGameBtn.addEventListener('click', () => {
    audioDeck.playSfx('click');
    const next = !gameOpen;
    setGameOpen(next);
    onGameToggle(next);
  });

  host.querySelector('#btn-overhang-min')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    setMinimized(true);
  });

  host.querySelector('#btn-overhang-restore')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    setMinimized(false);
  });

  host.querySelector('#btn-overhang-restore-game')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    setGameOpen(true);
    onGameToggle(true);
  });

  host.querySelector('#btn-pong-reset')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    pong.reset();
  });

  host.querySelector('#btn-deck-prev')?.addEventListener('click', () => {
    void audioDeck.prev();
  });

  deckPlayBtn.addEventListener('click', () => {
    void audioDeck.play();
  });

  host.querySelector('#btn-deck-stop')?.addEventListener('click', () => {
    audioDeck.stop();
  });

  host.querySelector('#btn-scope-spike')?.addEventListener('click', () => {
    scope.triggerFault();
  });

  return {
    setGameOpen,
    syncAudioUi,
    triggerPaddleSpike: () => scope.triggerPaddleSpike(),
    destroy: () => {
      if (rotateTimer !== null) window.clearInterval(rotateTimer);
      pong.stop();
      scope.destroy();
    },
  };
}
