// Turns raw history entries into the two lists suggestions are drawn from:
// pages you've visited and searches you've run. Each carries a weight that
// favours things you visit often and recently.

import { DAY } from '../shared/duration.js';
import { prettyUrl } from './match.js';

const MAX_TERM_LENGTH = 80;

// [host test, path prefix, query parameter]
const SEARCH_ENGINES = [
  [(host) => host.startsWith('google.'), '/search', 'q'],
  [(host) => host === 'bing.com', '/search', 'q'],
  [(host) => host === 'duckduckgo.com', '/', 'q'],
  [(host) => host === 'search.brave.com', '/search', 'q'],
  [(host) => host === 'kagi.com', '/search', 'q'],
  [(host) => host === 'perplexity.ai', '/search', 'q'],
  [(host) => host === 'ecosia.org', '/search', 'q'],
  [(host) => host === 'search.yahoo.com', '/search', 'p'],
];

export const EMPTY_CORPUS = { pages: [], searches: [] };

export function buildCorpus(entries, now = Date.now()) {
  const pages = new Map();
  const searches = new Map();

  for (const entry of entries) {
    if (!/^https?:/.test(entry.url || '')) continue;
    const weight = weigh(entry, now);

    const term = searchTermOf(entry.url);
    if (term) {
      merge(searches, term.toLowerCase(), { term, weight });
      continue; // a results page is a search, not a destination
    }

    const pretty = prettyUrl(entry.url);
    merge(pages, pretty, { url: entry.url, title: entry.title || '', pretty, weight });
  }

  const byWeight = (a, b) => b.weight - a.weight;
  return {
    pages: [...pages.values()].sort(byWeight),
    searches: [...searches.values()].sort(byWeight),
  };
}

/** The query behind a search-results URL, or null if it isn't one. */
export function searchTermOf(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    for (const [matchesHost, path, param] of SEARCH_ENGINES) {
      if (!matchesHost(host) || !parsed.pathname.startsWith(path)) continue;
      const term = (parsed.searchParams.get(param) || '').trim().replace(/\s+/g, ' ');
      return term && term.length <= MAX_TERM_LENGTH ? term : null;
    }
  } catch {}
  return null;
}

// Visits count logarithmically, typed visits count double, and the whole
// thing fades with age.
function weigh(entry, now) {
  const visits = (entry.visitCount || 1) + 2 * (entry.typedCount || 0);
  const ageDays = Math.max(0, now - (entry.lastVisitTime || 0)) / DAY;
  const freshness = ageDays < 4 ? 1 : ageDays < 14 ? 0.7 : ageDays < 31 ? 0.5 : 0.3;
  return Math.log2(1 + visits) * freshness;
}

function merge(map, key, item) {
  const existing = map.get(key);
  if (existing) existing.weight += item.weight;
  else map.set(key, item);
}
