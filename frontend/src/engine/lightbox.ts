// Vintage 35mm Slide Projector Full-Screen Optic Viewer
// Supports single slides & multi-frame roll advance with keyboard/swipe navigation.

export interface LightboxSlide {
  src: string;
  alt: string;
  caption?: string;
  coords?: string;
}

export interface LightboxOptions {
  src: string;
  alt: string;
  caption?: string;
  coords?: string;
  slides?: readonly LightboxSlide[];
  initialIndex?: number;
  rollLabel?: string;
  onStepSfx?: () => void;
}

let activeModal: HTMLElement | null = null;
let keyHandler: ((e: KeyboardEvent) => void) | null = null;

export function closeOpticLightbox(): void {
  if (activeModal) {
    activeModal.remove();
    activeModal = null;
  }
  if (keyHandler) {
    window.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openOpticLightbox(opts: LightboxOptions): void {
  closeOpticLightbox();

  const slideList: readonly LightboxSlide[] =
    opts.slides && opts.slides.length > 0
      ? opts.slides
      : [
          {
            src: opts.src,
            alt: opts.alt,
            caption: opts.caption,
            coords: opts.coords,
          },
        ];

  let currentIdx = Math.min(
    Math.max(0, opts.initialIndex ?? 0),
    slideList.length - 1,
  );
  const canStep = slideList.length > 1;
  const rollLabel = (opts.rollLabel || 'SINGLE SLIDE').toUpperCase();

  const overlay = document.createElement('div');
  overlay.className = 'optic-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', opts.caption || opts.alt || 'Optic Viewer');

  const frame = document.createElement('div');
  frame.className = 'optic-lightbox__frame glitch-popup-in';

  frame.innerHTML = `
    <div class="optic-lightbox__core">
      <div class="optic-lightbox__bar">
        <div class="optic-lightbox__grip louver-notches" aria-hidden="true"></div>
        <div class="optic-lightbox__title steel-plate hud-pixel">
          <span>▪ 35MM PROJECTOR // ${escapeText(rollLabel)}</span>
          <span class="optic-lightbox__meta" id="lb-coords"></span>
        </div>
        <button
          type="button"
          class="optic-lightbox__close hud-pixel"
          id="btn-lightbox-close"
          aria-label="Close full image viewer"
        >
          X
        </button>
      </div>

      <div class="proj-film-shell">
        <div class="proj-sprockets" aria-hidden="true"></div>

        <div class="proj-edge-code hud-pixel" aria-hidden="true">
          <span>SUPERPOSER 400</span>
          <span id="lb-edge-frame">01A</span>
          <span>SAFETY FILM</span>
        </div>

        <div class="optic-lightbox__stage" id="lb-stage">
          <div class="proj-gate" aria-hidden="true"></div>
          <img
            id="lb-img"
            src=""
            alt=""
            class="optic-lightbox__img"
          />
        </div>

        <div class="proj-sprockets" aria-hidden="true"></div>
      </div>

      <div class="optic-lightbox__foot hud-pixel">
        ${
          canStep
            ? `
              <button
                type="button"
                class="proj-step-btn bevel-raised hud-pixel"
                id="btn-lb-prev"
                aria-label="Previous slide"
              >
                ◄ PREV
              </button>
              <span class="proj-readout" id="lb-readout"></span>
              <button
                type="button"
                class="proj-step-btn bevel-raised hud-pixel"
                id="btn-lb-next"
                aria-label="Next slide"
              >
                NEXT ►
              </button>
            `
            : `
              <span class="proj-readout" id="lb-readout"></span>
              <span>ESC / TAP OUTSIDE</span>
            `
        }
      </div>
    </div>
  `;

  overlay.appendChild(frame);
  document.body.appendChild(overlay);
  activeModal = overlay;

  const imgEl = frame.querySelector<HTMLImageElement>('#lb-img')!;
  const stageEl = frame.querySelector<HTMLElement>('#lb-stage')!;
  const coordsEl = frame.querySelector<HTMLElement>('#lb-coords')!;
  const edgeFrameEl = frame.querySelector<HTMLElement>('#lb-edge-frame')!;
  const readoutEl = frame.querySelector<HTMLElement>('#lb-readout')!;

  const renderSlide = (animate: boolean): void => {
    const slide = slideList[currentIdx];
    const title = (slide.caption || slide.alt || 'OPTIC FRAME').toUpperCase();
    const meta = (slide.coords || 'FULL RESOLUTION').toUpperCase();
    const num = String(currentIdx + 1).padStart(2, '0');
    const total = String(slideList.length).padStart(2, '0');

    imgEl.src = slide.src;
    imgEl.alt = slide.alt;
    coordsEl.textContent = meta;
    edgeFrameEl.textContent = `${num}A`;
    readoutEl.textContent = canStep
      ? `FRAME ${num} / ${total} ▪ ${title}`
      : `SLIDE 01 / 01 ▪ ${title}`;

    if (animate) {
      stageEl.classList.remove('is-advancing');
      void stageEl.offsetWidth;
      stageEl.classList.add('is-advancing');
    }
  };

  const step = (delta: number): void => {
    if (!canStep) return;
    currentIdx = (currentIdx + delta + slideList.length) % slideList.length;
    opts.onStepSfx?.();
    renderSlide(true);
  };

  renderSlide(false);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeOpticLightbox();
    }
  });

  frame
    .querySelector('#btn-lightbox-close')
    ?.addEventListener('click', closeOpticLightbox);
  frame
    .querySelector('#btn-lb-prev')
    ?.addEventListener('click', () => step(-1));
  frame
    .querySelector('#btn-lb-next')
    ?.addEventListener('click', () => step(1));

  // Horizontal touch swipe inside projector stage
  let touchStartX = 0;
  let touchActive = false;
  stageEl.addEventListener(
    'touchstart',
    (e) => {
      if (!canStep || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchActive = true;
    },
    { passive: true },
  );
  stageEl.addEventListener(
    'touchend',
    (e) => {
      if (!touchActive || e.changedTouches.length !== 1) return;
      touchActive = false;
      const dx = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(dx) >= 40) {
        step(dx < 0 ? 1 : -1);
      }
    },
    { passive: true },
  );

  keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeOpticLightbox();
    } else if (canStep && e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    } else if (canStep && e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    }
  };
  window.addEventListener('keydown', keyHandler);
}
