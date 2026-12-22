// Shared fixtures. The modules under test are pure, but a few import code
// that touches `chrome` at load time, so a minimal stand-in goes first.

const store = new Map();
globalThis.chrome = {
  runtime: { getURL: (path) => `chrome-extension://test/${path}` },
  storage: {
    local: {
      get: async (defaults) =>
        Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, store.get(key) ?? value])),
      set: async (changes) => {
        for (const [key, value] of Object.entries(changes)) store.set(key, value);
      },
      remove: async (key) => void store.delete(key),
    },
  },
};

export const storage = store;

export const NOW = Date.UTC(2026, 11, 22, 17, 0); // noon in Toronto
const DAY = 24 * 60 * 60 * 1000;

export const visit = (title, url, visitCount, daysAgo, typedCount = 0) => ({
  title,
  url,
  visitCount,
  typedCount,
  lastVisitTime: Date.now() - daysAgo * DAY,
});

export const searched = (term, daysAgo = 1) =>
  visit(`${term} - Google Search`, `https://www.google.com/search?q=${encodeURIComponent(term)}`, 1, daysAgo);

export const tab = (id, title, url, extra = {}) => ({ id, windowId: 1, title, url, ...extra });

/** A short label per result, for readable assertions. */
export const labels = (results) =>
  results.map((result) => `${result.kind}:${result.command ?? result.title}`);
