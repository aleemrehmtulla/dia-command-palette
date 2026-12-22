// The browser's own pages. They never appear in history, so the palette
// carries a short list and matches them by name: "ext" → Extensions.
//
// `chrome://` addresses are used throughout; Chromium browsers that brand
// their own scheme (dia://, brave://, edge://) accept them and redirect. A
// browser that has replaced one of these pages with its own UI may show an
// error page for it.

const PAGES = [
  { name: 'Extensions', url: 'chrome://extensions' },
  { name: 'Extension shortcuts', url: 'chrome://extensions/shortcuts', aliases: ['keyboard shortcuts', 'shortcuts'] },
  { name: 'Settings', url: 'chrome://settings', aliases: ['preferences'] },
  { name: 'History', url: 'chrome://history' },
  { name: 'Downloads', url: 'chrome://downloads' },
  { name: 'Bookmarks', url: 'chrome://bookmarks' },
  { name: 'Clear browsing data', url: 'chrome://settings/clearBrowserData', aliases: ['clear history', 'clear cache'] },
  { name: 'Flags', url: 'chrome://flags', aliases: ['experiments'] },
  { name: 'Browser version', url: 'chrome://version', aliases: ['version', 'about'] },
];

const MIN_QUERY_LENGTH = 3;
const MAX_PAGES = 2;

/**
 * Pages whose name or an alias starts with the query, best first. `exact`
 * marks one that was named in full ("settings", not "sett").
 */
export function browserPages(query) {
  const lower = query.trim().toLowerCase();
  if (lower.length < MIN_QUERY_LENGTH) return [];
  return PAGES.filter((page) => labels(page).some((label) => label.startsWith(lower)))
    .map((page) => ({ ...page, exact: labels(page).includes(lower) }))
    .sort((a, b) => b.exact - a.exact)
    .slice(0, MAX_PAGES);
}

/** The page at a browser address, for a learned pick. */
export function pageByUrl(url) {
  return PAGES.find((page) => page.url === url) ?? null;
}

export function pageNames() {
  return PAGES.map((page) => page.name.toLowerCase());
}

function labels(page) {
  return [page.name.toLowerCase(), ...(page.aliases ?? [])];
}
