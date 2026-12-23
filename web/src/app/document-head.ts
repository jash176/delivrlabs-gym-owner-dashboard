import { useEffect } from 'react';

/** SVG monogram favicon. TODO: real artwork from the backend. */
export function monogramFavicon(monogram: string, fill: string, ink: string, radius: number): string {
  const r = Math.min(28, Math.max(6, radius * 1.6));
  const size = monogram.length > 1 ? 30 : 38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${r}" fill="${fill}"/><text x="32" y="33" dominant-baseline="central" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-weight="800" font-size="${size}" letter-spacing="-1" fill="${ink}">${monogram}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function ensureLink(rel: string): HTMLLinkElement {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  return el;
}

function ensureMeta(name: string): HTMLMetaElement {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  return el;
}

/** Keep the tab's title, favicon and `theme-color` in step with the gym. */
export function useDocumentHead(opts: { title: string; monogram: string; fill: string; ink: string; themeColor: string; radius: number }) {
  const { title, monogram, fill, ink, themeColor, radius } = opts;
  useEffect(() => {
    document.title = title;
  }, [title]);
  useEffect(() => {
    const link = ensureLink('icon');
    link.type = 'image/svg+xml';
    link.href = monogramFavicon(monogram, fill, ink, radius);
  }, [monogram, fill, ink, radius]);
  useEffect(() => {
    ensureMeta('theme-color').content = themeColor;
  }, [themeColor]);
}
