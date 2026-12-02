// Screenshot viewer. Every screenshot is a plain link to its image, so it opens
// without JavaScript; this turns links marked data-zoom, and the Markdown
// screenshots of the guides, into a dialog with Fit / Actual size. Phones open at
// actual size so dense app text can be read by panning. Escape closes (native
// dialog) and focus goes back to the screenshot that opened it.
const dialog = document.querySelector<HTMLDialogElement>('[data-lightbox]');
const big = document.querySelector<HTMLImageElement>('[data-lightbox-img]');
const caption = document.querySelector<HTMLElement>('[data-lightbox-caption]');
const mode = document.querySelector<HTMLButtonElement>('[data-lightbox-mode]');
const openLink = document.querySelector<HTMLAnchorElement>('[data-lightbox-open]');
const body = document.querySelector<HTMLElement>('[data-lightbox-body]');
const phone = window.matchMedia('(max-width: 50rem)');
let opener: HTMLElement | null = null;

function setActual(on: boolean) {
  if (!dialog || !mode) return;
  dialog.classList.toggle('is-actual', on);
  mode.setAttribute('aria-pressed', String(on));
  mode.textContent = on ? 'Fit to screen' : 'Actual size';
}

function show(src: string, alt: string, text: string, from: HTMLElement) {
  if (!dialog || !big || !caption || !openLink) return;
  opener = from;
  big.src = src;
  big.alt = alt;
  caption.textContent = text;
  openLink.href = src;
  setActual(phone.matches);
  dialog.showModal();
  body?.scrollTo(0, 0);
}

if (dialog && big && caption && mode && openLink) {
  document.addEventListener('click', (ev) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>('a[data-zoom]');
    if (!link) return;
    ev.preventDefault();
    const img = link.querySelector('img') ?? link.closest('figure')?.querySelector('img') ?? null;
    show(link.href, img?.alt ?? '', link.dataset.caption ?? img?.alt ?? '', link);
  });

  // Markdown screenshots (generated guide and mod pages): the image itself opens the viewer.
  document.querySelectorAll<HTMLImageElement>('.sl-markdown-content img:not(.pixel, .brand-icon, .not-content img)').forEach((img) => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', `Enlarge: ${img.alt || 'screenshot'}`);
    const text = () => {
      const next = img.nextElementSibling;
      return next && next.tagName === 'EM' ? (next.textContent ?? '') : img.alt;
    };
    const open = () => show(img.currentSrc || img.src, img.alt, text(), img);
    img.addEventListener('click', open);
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  mode.addEventListener('click', () => setActual(!dialog.classList.contains('is-actual')));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    opener?.focus();
    opener = null;
  });
}
