// 2001-2002 Full-Screen Optic Inspector Lightbox (z-index above all chassis layers)

export interface LightboxOptions {
  src: string;
  alt: string;
  caption?: string;
  coords?: string;
}

let activeModal: HTMLElement | null = null;
let escHandler: ((e: KeyboardEvent) => void) | null = null;

export function closeOpticLightbox(): void {
  if (activeModal) {
    activeModal.remove();
    activeModal = null;
  }
  if (escHandler) {
    window.removeEventListener('keydown', escHandler);
    escHandler = null;
  }
}

export function openOpticLightbox(opts: LightboxOptions): void {
  closeOpticLightbox();

  const overlay = document.createElement('div');
  overlay.className = 'optic-lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', opts.caption || opts.alt || 'Optic Viewer');

  const frame = document.createElement('div');
  frame.className = 'optic-lightbox__frame wipe-in-stepped';

  const title = (opts.caption || opts.alt || 'OPTIC FRAME').toUpperCase();
  const meta = (opts.coords || 'FULL RESOLUTION').toUpperCase();

  frame.innerHTML = `
    <div class="optic-lightbox__core">
      <div class="optic-lightbox__bar">
        <div class="optic-lightbox__grip louver-notches" aria-hidden="true"></div>
        <div class="optic-lightbox__title steel-plate hud-pixel">
          <span>▪ ${escapeText(title)}</span>
          <span class="optic-lightbox__meta">${escapeText(meta)}</span>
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

      <div class="optic-lightbox__stage bevel-recessed scanline-weave">
        <img
          src="${escapeText(opts.src)}"
          alt="${escapeText(opts.alt)}"
          class="optic-lightbox__img"
        />
      </div>

      <div class="optic-lightbox__foot hud-pixel">
        <span>FULL OPTIC VIEW</span>
        <span>ESC OR CLICK OUTSIDE TO CLOSE</span>
      </div>
    </div>
  `;

  overlay.appendChild(frame);
  document.body.appendChild(overlay);
  activeModal = overlay;

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeOpticLightbox();
    }
  });

  frame
    .querySelector('#btn-lightbox-close')
    ?.addEventListener('click', closeOpticLightbox);

  escHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeOpticLightbox();
    }
  };
  window.addEventListener('keydown', escHandler);
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
