// Inline completion: given what's typed, the single most likely thing the
// user is heading for. Tried in order: a site address, a browser page or
// command by name, a past search, the top web suggestion if those are turned
// on, then a page title. Returns the text to append, or null.

import { commandNames } from './commands.js';
import { hostOf, prettyUrl } from './match.js';
import { pageNames } from './pages.js';

const TAB_WEIGHT = 4; // an open tab outranks most history
const MAX_LENGTH = 80;
const MIN_TITLE_PREFIX = 3;
// A page needs more than one stray visit behind it before it's offered.
const MIN_PAGE_WEIGHT = 1.5;

/** @returns {{ rest: string, value: string, kind: 'address' | 'name' | 'search' | 'title' } | null} */
export function complete(typed, { tabs, corpus, suggestions = [], current = null }) {
  if (!typed || typed !== typed.trimStart()) return null;
  const lower = typed.toLowerCase();

  // Page titles come last and need a longer prefix: they're the weakest
  // guess, and a wrong one in the search box is more annoying than none.
  const long = lower.length >= MIN_TITLE_PREFIX;
  const names = [...pageNames(), ...commandNames(current)];
  const sources = [
    ['address', () => completeAddress(lower, tabs, corpus.pages)],
    ['name', () => long && bestPrefixMatch(lower, names.map((name) => [name, 1]))],
    ['search', () => bestPrefixMatch(lower, corpus.searches.map((search) => [search.term, search.weight]))],
    // Suggestions arrive best-first, so weight them by position.
    ['search', () => bestPrefixMatch(lower, suggestions.map((term, index) => [term, suggestions.length - index]))],
    ['title', () => long && bestPrefixMatch(lower, titles(tabs, corpus.pages), MIN_PAGE_WEIGHT)],
  ];

  for (const [kind, find] of sources) {
    const candidate = find();
    // Show the suggestion after what was typed, but accept it in its own casing.
    if (candidate) return { rest: candidate.slice(typed.length), value: candidate, kind };
  }
  return null;
}

// While the user is still inside the host, complete to the host ("gith" →
// "github.com"). Once they've typed a slash, complete to a full address.
function completeAddress(lower, tabs, pages) {
  if (/\s/.test(lower) || lower.includes('://')) return null;

  const tally = new Map();
  const consider = (pretty, weight) => {
    if (pretty.includes('://') || !pretty.toLowerCase().startsWith(lower)) return;
    const host = hostOf(pretty);
    let text;
    if (lower.length < host.length) text = host;
    else if (lower.includes('/')) text = pretty;
    else return;
    if (text.length === lower.length || text.length > MAX_LENGTH) return;
    tally.set(text, (tally.get(text) || 0) + weight);
  };

  for (const tab of tabs) consider(prettyUrl(tab.url), TAB_WEIGHT);
  for (const page of pages) consider(page.pretty, page.weight);
  const best = heaviest(tally);
  return best && tally.get(best) >= MIN_PAGE_WEIGHT ? best : null;
}

function titles(tabs, pages) {
  return [
    ...tabs.map((tab) => [tab.title || '', TAB_WEIGHT]),
    ...pages.map((page) => [page.title, page.weight]),
  ];
}

function bestPrefixMatch(lower, weighted, minWeight = 0) {
  const tally = new Map();
  for (const [text, weight] of weighted) {
    if (text.length <= lower.length || text.length > MAX_LENGTH) continue;
    if (!text.toLowerCase().startsWith(lower)) continue;
    tally.set(text, (tally.get(text) || 0) + weight);
  }
  const best = heaviest(tally);
  return best && tally.get(best) >= minWeight ? best : null;
}

function heaviest(tally) {
  let best = null;
  let bestWeight = -Infinity;
  for (const [text, weight] of tally) {
    if (weight > bestWeight) [best, bestWeight] = [text, weight];
  }
  return best;
}
