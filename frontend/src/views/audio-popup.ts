// Compact Floating Audio Deck Popover (AUDIO_DECK.EXE)
// Triggered from the bottom footer bar so audio controls never clutter [DECK].

import type { AudioDeck, AudioDeckState } from '../engine/audio-deck';
import { createOscilloscope } from '../engine/scope';

export interface AudioPopupController {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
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

export function mountAudioPopup(
  host: HTMLElement,
  audioDeck: AudioDeck,
  onOpenChange?: (open: boolean) => void,
): AudioPopupController {
  let openState = false;
  const initialAudio = audioDeck.getState();

  host.innerHTML = `
    <div class="audio-popup-backdrop" id="audio-popup-backdrop" hidden>
      <div
        class="audio-popup bevel-channel glitch-popup-in"
        id="audio-popup"
        role="dialog"
        aria-modal="false"
        aria-label="Audio Deck Controls"
      >
        <div class="audio-popup__head steel-plate hud-pixel">
          <span>▪ AUDIO_DECK.EXE</span>
          <span
            class="audio-state-pill hud-pixel"
            id="audio-pop-pill"
            data-live="${initialAudio.playing}"
          >
            ${initialAudio.playing ? 'PLAY' : 'IDLE'}
          </span>
          <button
            type="button"
            class="audio-popup__close hud-pixel"
            id="btn-audio-pop-close"
            aria-label="Close audio popup"
          >
            X
          </button>
        </div>

        <div class="audio-popup__body scanline-weave">
          <div class="track-ticker-well bevel-recessed hud-pixel" id="audio-pop-title">
            01 ▪ ${escapeText(initialAudio.trackTitle)} (${escapeText(initialAudio.trackTag)})
          </div>

          <div class="audio-controls-row">
            <button
              type="button"
              class="deck-btn hud-pixel"
              id="btn-audio-pop-prev"
              aria-label="Previous audio loop"
            >
              |&lt; PREV
            </button>
            <button
              type="button"
              class="deck-btn hud-pixel"
              id="btn-audio-pop-play"
              data-active="${initialAudio.playing}"
              aria-label="Play audio loop"
            >
              |&gt; PLAY
            </button>
            <button
              type="button"
              class="deck-btn hud-pixel"
              id="btn-audio-pop-stop"
              aria-label="Stop audio loop"
            >
              [] STOP
            </button>
          </div>

          <div class="scope-well bevel-recessed" id="audio-pop-scope-well">
            <canvas class="scope-canvas" id="audio-pop-scope-canvas" width="156" height="38"></canvas>
          </div>

          <div class="scope-footer">
            <button
              type="button"
              class="spike-btn hud-pixel"
              id="btn-audio-pop-spike"
            >
              [SPIKE FAULT]
            </button>
            <span class="scope-status hud-pixel" id="audio-pop-scope-status">
              STANDBY
            </span>
          </div>
        </div>
      </div>
    </div>
  `;

  const backdrop = host.querySelector<HTMLElement>('#audio-popup-backdrop')!;
  const popup = host.querySelector<HTMLElement>('#audio-popup')!;
  const pill = host.querySelector<HTMLElement>('#audio-pop-pill')!;
  const titleEl = host.querySelector<HTMLElement>('#audio-pop-title')!;
  const playBtn = host.querySelector<HTMLButtonElement>('#btn-audio-pop-play')!;
  const scopeCanvas = host.querySelector<HTMLCanvasElement>('#audio-pop-scope-canvas')!;
  const scopeWell = host.querySelector<HTMLElement>('#audio-pop-scope-well')!;
  const scopeStatus = host.querySelector<HTMLElement>('#audio-pop-scope-status')!;

  const scope = createOscilloscope({
    canvas: scopeCanvas,
    statusEl: scopeStatus,
    wellEl: scopeWell,
    initiallyActive: false,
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

  const open = (): void => {
    openState = true;
    backdrop.hidden = false;
    popup.classList.remove('glitch-popup-in');
    void popup.offsetWidth;
    popup.classList.add('glitch-popup-in');
    scope.setActive(true);
    onOpenChange?.(true);
  };

  const close = (): void => {
    if (!openState) return;
    openState = false;
    backdrop.hidden = true;
    scope.setActive(false);
    onOpenChange?.(false);
  };

  const toggle = (): void => {
    if (openState) close();
    else open();
  };

  const syncAudioUi = (s: AudioDeckState): void => {
    playBtn.dataset.active = String(s.playing);
    pill.dataset.live = String(s.playing);
    pill.textContent = s.loading
      ? 'LOAD'
      : s.playing
        ? 'PLAY'
        : s.enabled
          ? 'ARMED'
          : 'IDLE';
    const num = String(s.trackIndex + 1).padStart(2, '0');
    titleEl.textContent = `${num} ▪ ${s.trackTitle} (${s.trackTag})`;
  };

  host.querySelector('#btn-audio-pop-close')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    close();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      audioDeck.playSfx('click');
      close();
    }
  });

  host.querySelector('#btn-audio-pop-prev')?.addEventListener('click', () => {
    void audioDeck.prev();
  });

  playBtn.addEventListener('click', () => {
    void audioDeck.play();
  });

  host.querySelector('#btn-audio-pop-stop')?.addEventListener('click', () => {
    audioDeck.stop();
  });

  host.querySelector('#btn-audio-pop-spike')?.addEventListener('click', () => {
    scope.triggerFault();
  });

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && openState) {
      close();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  return {
    open,
    close,
    toggle,
    isOpen: () => openState,
    syncAudioUi,
    triggerPaddleSpike: () => scope.triggerPaddleSpike(),
    destroy: () => {
      window.removeEventListener('keydown', handleKeyDown);
      scope.destroy();
    },
  };
}
