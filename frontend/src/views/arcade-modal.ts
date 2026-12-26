// Dedicated Arcade Modal (ARCADE.EXE — STATIC_SNAKE.EXE & PONG.EXE)
// Accessible directly from Home Title Screen (03 ARCADE) and the [ARCADE] topbar control.

import type { AudioDeck } from '../engine/audio-deck';
import { createPongGame } from '../engine/pong';
import { createSnakeGame } from '../engine/snake';

export type ArcadeGameId = 'snake' | 'pong';

export interface ArcadeModalController {
  open: (game?: ArcadeGameId) => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export function mountArcadeModal(
  host: HTMLElement,
  audioDeck: AudioDeck,
  onPaddleOrEat?: () => void,
  onOpenChange?: (open: boolean) => void,
): ArcadeModalController {
  let openState = false;
  let activeGame: ArcadeGameId = 'snake';

  host.innerHTML = `
    <div class="arcade-backdrop" id="arcade-backdrop" hidden>
      <div
        class="arcade-modal glitch-popup-in"
        id="arcade-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Arcade Cartridge Bay"
      >
        <div class="arcade-modal__inner">
          <div class="deck-header">
            <div class="deck-header__louvers louver-notches" aria-hidden="true"></div>
            <div class="deck-header__title steel-plate hud-pixel">
              <span>▪ ARCADE.EXE ▪ CARTRIDGE BAY</span>
              <span style="color: var(--signal-accent);">2 CARTS</span>
            </div>
            <button
              type="button"
              class="deck-close-btn hud-pixel"
              id="btn-arcade-close"
              aria-label="Close arcade modal"
            >
              X
            </button>
          </div>

          <div class="arcade-body stage-atmosphere">
            <div class="game-switcher" role="tablist" aria-label="Select Mini Game">
              <button
                type="button"
                class="deck-option-btn hud-pixel"
                data-arcade-game="snake"
                aria-pressed="true"
              >
                01 STATIC_SNAKE
              </button>
              <button
                type="button"
                class="deck-option-btn hud-pixel"
                data-arcade-game="pong"
                aria-pressed="false"
              >
                02 PONG.EXE
              </button>
            </div>

            <div class="deck-card bevel-channel" id="arcade-card-snake">
              <div class="deck-card__head steel-plate hud-pixel">
                <span class="pong-hud__score" id="arcade-snake-score">
                  PTS 00 ▪ HI 00
                </span>
                <button type="button" class="deck-btn hud-pixel" style="min-height: 34px;" id="btn-arcade-snake-reset">
                  [RESET]
                </button>
              </div>

              <div class="deck-card__body scanline-weave">
                <div class="pong-well bevel-recessed">
                  <canvas class="pong-canvas" id="arcade-snake-canvas" width="280" height="170"></canvas>
                </div>

                <div class="snake-dpad" aria-label="Snake D-Pad Controls">
                  <span class="snake-dpad__spacer" aria-hidden="true"></span>
                  <button type="button" class="pong-touch-btn hud-pixel" data-arcade-dir="up">▲</button>
                  <span class="snake-dpad__spacer" aria-hidden="true"></span>
                  <button type="button" class="pong-touch-btn hud-pixel" data-arcade-dir="left">◄</button>
                  <button type="button" class="pong-touch-btn hud-pixel" data-arcade-dir="down">▼</button>
                  <button type="button" class="pong-touch-btn hud-pixel" data-arcade-dir="right">►</button>
                </div>

                <div class="dotted-rail-h" aria-hidden="true"></div>
                <span class="deck-card__hint">
                  Eat cyan nodes, avoid red static blocks. Arrows/WASD, D-Pad, or swipe.
                </span>
              </div>
            </div>

            <div class="deck-card bevel-channel" id="arcade-card-pong" hidden>
              <div class="deck-card__head steel-plate hud-pixel">
                <span class="pong-hud__score" id="arcade-pong-score">
                  USR 00 ▪ PONG.EXE ▪ CPU 00
                </span>
                <button type="button" class="deck-btn hud-pixel" style="min-height: 34px;" id="btn-arcade-pong-reset">
                  [RESET]
                </button>
              </div>

              <div class="deck-card__body scanline-weave">
                <div class="pong-well bevel-recessed">
                  <canvas class="pong-canvas" id="arcade-pong-canvas" width="280" height="170"></canvas>
                </div>

                <div class="pong-touch-controls" aria-label="Paddle Controls">
                  <button type="button" class="pong-touch-btn hud-pixel" id="btn-arcade-pong-up">
                    ▲ UP
                  </button>
                  <button type="button" class="pong-touch-btn hud-pixel" id="btn-arcade-pong-down">
                    ▼ DOWN
                  </button>
                </div>

                <div class="dotted-rail-h" aria-hidden="true"></div>
                <span class="deck-card__hint">
                  Desktop: mouse atau tombol ↑/↓ (W/S). Mobile: geser arena atau tahan ▲/▼.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const backdrop = host.querySelector<HTMLElement>('#arcade-backdrop')!;
  const modal = host.querySelector<HTMLElement>('#arcade-modal')!;
  const snakeCard = host.querySelector<HTMLElement>('#arcade-card-snake')!;
  const pongCard = host.querySelector<HTMLElement>('#arcade-card-pong')!;
  const snakeCanvas = host.querySelector<HTMLCanvasElement>('#arcade-snake-canvas')!;
  const snakeScoreEl = host.querySelector<HTMLElement>('#arcade-snake-score')!;
  const pongCanvas = host.querySelector<HTMLCanvasElement>('#arcade-pong-canvas')!;
  const pongScoreEl = host.querySelector<HTMLElement>('#arcade-pong-score')!;

  const pong = createPongGame({
    canvas: pongCanvas,
    onScore: (user, cpu) => {
      pongScoreEl.textContent = `USR ${String(user).padStart(2, '0')} ▪ PONG.EXE ▪ CPU ${String(cpu).padStart(2, '0')}`;
      audioDeck.playSfx('score');
    },
    onPaddleHit: () => {
      audioDeck.playSfx('paddle');
      onPaddleOrEat?.();
    },
  });

  const snake = createSnakeGame({
    canvas: snakeCanvas,
    onScore: (score, high) => {
      snakeScoreEl.textContent = `PTS ${String(score).padStart(2, '0')} ▪ HI ${String(high).padStart(2, '0')}`;
    },
    onEat: () => {
      audioDeck.playSfx('eat');
      onPaddleOrEat?.();
    },
    onGameOver: () => {
      audioDeck.playSfx('gameover');
    },
  });

  const syncLoops = (): void => {
    if (!openState) {
      snake.stop();
      pong.stop();
      return;
    }
    if (activeGame === 'pong') {
      snake.stop();
      pong.start();
    } else {
      pong.stop();
      snake.start();
    }
  };

  const selectGame = (game: ArcadeGameId): void => {
    activeGame = game;
    host
      .querySelectorAll<HTMLButtonElement>('[data-arcade-game]')
      .forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.arcadeGame === game));
      });
    snakeCard.hidden = game !== 'snake';
    pongCard.hidden = game !== 'pong';
    syncLoops();
  };

  const open = (game?: ArcadeGameId): void => {
    if (game) activeGame = game;
    openState = true;
    backdrop.hidden = false;
    modal.classList.remove('glitch-popup-in');
    void modal.offsetWidth;
    modal.classList.add('glitch-popup-in');
    selectGame(activeGame);
    onOpenChange?.(true);
  };

  const close = (): void => {
    if (!openState) return;
    openState = false;
    backdrop.hidden = true;
    syncLoops();
    onOpenChange?.(false);
  };

  const toggle = (): void => {
    if (openState) close();
    else open();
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
    host.querySelector<HTMLButtonElement>('#btn-arcade-pong-up'),
    (active) => pong.setMoveUp(active),
  );
  bindHoldButton(
    host.querySelector<HTMLButtonElement>('#btn-arcade-pong-down'),
    (active) => pong.setMoveDown(active),
  );

  host
    .querySelectorAll<HTMLButtonElement>('[data-arcade-game]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        audioDeck.playSfx('click');
        const choice = btn.dataset.arcadeGame as ArcadeGameId | undefined;
        if (choice) selectGame(choice);
      });
    });

  host
    .querySelectorAll<HTMLButtonElement>('[data-arcade-dir]')
    .forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const d = btn.dataset.arcadeDir as 'up' | 'down' | 'left' | 'right' | undefined;
        if (d) snake.setDirection(d);
      });
    });

  host.querySelector('#btn-arcade-snake-reset')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    snake.reset();
  });

  host.querySelector('#btn-arcade-pong-reset')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    pong.reset();
  });

  host.querySelector('#btn-arcade-close')?.addEventListener('click', () => {
    audioDeck.playSfx('click');
    close();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      audioDeck.playSfx('click');
      close();
    }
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
    destroy: () => {
      window.removeEventListener('keydown', handleKeyDown);
      snake.stop();
      pong.stop();
    },
  };
}
