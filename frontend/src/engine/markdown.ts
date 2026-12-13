// Minimal, strict XSS-safe Markdown renderer (Rule 03: escape HTML first, block javascript: URLs)
import { createRetroImage, type OpticsFilter } from './retro-image';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed.replace(/"/g, '%22');
  }
  return null;
}

function renderInline(escaped: string): string {
  // Inline code spans first so markers inside backticks stay literal
  const codeTokens: string[] = [];
  let text = escaped.replace(/`([^`]+)`/g, (_match, code: string) => {
    const idx = codeTokens.push(`<code class="md-inline-code">${code}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });

  // Safe links [label](url)
  text = text.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_match, label: string, url: string) => {
      const safe = sanitizeHref(url);
      if (!safe) return label;
      const isExternal = safe.startsWith('http');
      const attrs = isExternal
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      return `<a class="md-link" href="${safe}"${attrs}>${label}</a>`;
    },
  );

  // Strong & emphasis
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Restore inline code tokens
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => {
    return codeTokens[Number(idx)] ?? '';
  });

  return text;
}

export function renderSafeMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  let inCode = false;
  let codeLines: string[] = [];
  let inList = false;
  let paraLines: string[] = [];

  const flushParagraph = (): void => {
    if (paraLines.length === 0) return;
    const joined = paraLines.join(' ').trim();
    if (joined) {
      out.push(`<p class="copy-block">${renderInline(escapeHtml(joined))}</p>`);
    }
    paraLines = [];
  };

  const flushList = (): void => {
    if (!inList) return;
    out.push('</ul>');
    inList = false;
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushParagraph();
      flushList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        out.push(
          `<pre class="code-well bevel-recessed micro-grid"><code>${escapeHtml(
            codeLines.join('\n'),
          )}</code></pre>`,
        );
        inCode = false;
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    // Standalone image line: ![alt](url) -> <RetroImage> figure slot
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      flushParagraph();
      flushList();
      const rawAlt = imgMatch[1].trim() || 'FIGURE';
      const safeSrc = sanitizeHref(imgMatch[2]);
      if (safeSrc) {
        out.push(
          `<figure class="md-figure bevel-raised"><div class="md-figure__slot bevel-recessed" data-retro-src="${escapeHtml(
            safeSrc,
          )}" data-retro-alt="${escapeHtml(
            rawAlt,
          )}"></div><figcaption class="md-figure__cap steel-plate hud-pixel"><span>▪ ${escapeHtml(
            rawAlt.toUpperCase(),
          )}</span><span>BAYER 4X4</span></figcaption></figure>`,
        );
      }
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flushParagraph();
      flushList();
      out.push(
        `<h3 class="md-h3">${renderInline(escapeHtml(trimmed.slice(4)))}</h3>`,
      );
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      flushList();
      out.push(
        `<h2 class="md-h2">${renderInline(escapeHtml(trimmed.slice(3)))}</h2>`,
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph();
      flushList();
      out.push(
        `<blockquote class="md-quote bevel-recessed">${renderInline(
          escapeHtml(trimmed.slice(2)),
        )}</blockquote>`,
      );
      continue;
    }

    if (trimmed.startsWith('- ')) {
      flushParagraph();
      if (!inList) {
        out.push('<ul class="md-list">');
        inList = true;
      }
      out.push(
        `<li><span class="md-bullet">▪</span><span>${renderInline(
          escapeHtml(trimmed.slice(2)),
        )}</span></li>`,
      );
      continue;
    }

    flushList();
    paraLines.push(trimmed);
  }

  if (inCode) {
    out.push(
      `<pre class="code-well bevel-recessed micro-grid"><code>${escapeHtml(
        codeLines.join('\n'),
      )}</code></pre>`,
    );
  }
  flushParagraph();
  flushList();

  return out.join('\n');
}

export function hydrateMarkdownRetroImages(
  container: HTMLElement,
  filter: OpticsFilter,
): void {
  const slots = container.querySelectorAll<HTMLElement>('.md-figure__slot[data-retro-src]');
  slots.forEach((slot, idx) => {
    const src = slot.dataset.retroSrc;
    if (!src) return;
    const alt = slot.dataset.retroAlt ?? 'Article figure';
    slot.innerHTML = '';
    slot.appendChild(
      createRetroImage({
        src,
        alt,
        width: 520,
        height: 240,
        pixelStep: 0.6,
        label: `FIG ${String(idx + 1).padStart(2, '0')}`,
        caption: alt,
        lightbox: true,
        filter,
      }),
    );
  });
}
