type BrowserMetadata = {
  title: string;
  emoji: string;
};

function getFaviconHref(emoji: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" font-size="52">${emoji}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function upsertLink(rel: string, href: string) {
  if (typeof document === 'undefined') return;

  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
}

export function applyBrowserMetadata({ title, emoji }: BrowserMetadata) {
  if (typeof document === 'undefined') return;

  document.title = `${title} • FreePlix`;
  const faviconHref = getFaviconHref(emoji);

  upsertLink('icon', faviconHref);
  upsertLink('shortcut icon', faviconHref);
  upsertLink('apple-touch-icon', faviconHref);
}
