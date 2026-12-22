// Turns the current query and everything the palette knows into the ordered
// result list. The first row is a guess at what the user is trying to reach:
//
//   - they asked something it can answer itself ("1 + 1", "30°F to
//     celsius", "singapore time") → the answer
//   - they've typed this before and picked the same thing each time → that
//   - they named a browser page or a command in full ("settings") → those
//   - they typed an address ("acme.dev")  → that address
//   - they typed a word history knows ("claude") → that site
//   - otherwise → a tab whose title or address starts with what they typed
//
// If the destination is already open, the row switches to that tab instead
// of opening a duplicate. Everything else follows in the usual order: browser
// pages and commands that partly match, other matching tabs, "open this
// URL", "search the web", past searches, web suggestions (if turned on),
// bookmarks, recently closed tabs, and a few history pages.
//
// Result shape: { kind, title, detail?, hint, section?, icon?, pageUrl?,
// plain?, firm?, ...payload } where `kind` is tab | url | search
// | command | restore | newtab | answer | options. `firm` marks a first row
// the palette is sure of, which Enter opens even over an inline completion.

import { describePick, learnedPick } from '../shared/learning.js';
import { looksLikeCurrency } from './answers/currency.js';
import { instantAnswer } from './answers/index.js';
import { commandById, matchCommands } from './commands.js';
import { addressKey, hostKey, isTypoScore, looksLikeFileName, prettyUrl, score, toUrl } from './match.js';
import { browserPages, pageByUrl } from './pages.js';
import { topSite } from './tophit.js';

const MAX_SEARCHES = 3;
const MAX_SUGGESTIONS = 4;
const MAX_BOOKMARKS = 3;
const MAX_CLOSED = 2;
const MAX_HISTORY = 3;
// A tab at or above this score starts with the query, in its title or address.
const STRONG_TAB_SCORE = 90;
// Pages below this only matched as scattered fragments; not worth a row.
const MIN_PAGE_SCORE = 40;

export function buildResults({
  query,
  tabs,
  corpus,
  suggestions = [],
  settings = {},
  rates = null,
  bookmarks = [],
  closed = [],
  picks = [],
  current = null, // the tab the palette was opened over
  now = Date.now(),
}) {
  if (!query) {
    return [
      ...tabs.map((tab) => tabResult(tab, 'Recent tabs')),
      { kind: 'newtab', title: 'New tab', icon: 'plus', hint: 'Open' },
    ];
  }

  const matches = exactFirst(
    tabs
      .map((tab, recency) => ({ tab, recency, score: score(tab.title, tab.url, query) }))
      .filter((entry) => entry.score > 0)
  ).sort((a, b) => b.score - a.score || a.recency - b.recency);

  // Prefer the exact address from history (right scheme, right case) over a guess.
  const known = corpus.pages.find((page) => page.pretty.toLowerCase() === query.toLowerCase());
  const typedUrl = known?.url ?? toUrl(query);
  const typedAddress = typedUrl && addressKey(typedUrl);
  const site = topSite(query, corpus.pages);
  const siteIsTyped = site && addressKey(site.url) === typedAddress;

  // A typed address is taken literally unless it's only the start of a site
  // the user visits ("acme.de" on the way to "acme.dev").
  // A file name the user has never visited as a site is a search first; the
  // address is still offered, under it.
  const fileName = !known && looksLikeFileName(query);
  const literal = typedUrl && !fileName && (!site || siteIsTyped || query.includes('/'));

  const urlRow = typedUrl && { kind: 'url', url: typedUrl, title: query, icon: 'globe', hint: 'Open URL', plain: true };
  const siteRow = site && {
    kind: 'url',
    url: site.url,
    // Lead with whichever half matched what was typed.
    title: site.byTitle ? site.title : site.host,
    detail: site.byTitle ? site.host : site.title,
    pageUrl: site.url,
    hint: 'Open',
  };

  let topTab; // an open tab that is the destination
  let topRow; // otherwise, the row that opens it
  if (literal) {
    topTab = tabs.find((tab) => addressKey(tab.url) === typedAddress);
    topRow = siteIsTyped ? siteRow : urlRow;
  } else if (site) {
    topTab = site.byTitle
      ? tabs.find((tab) => addressKey(tab.url) === addressKey(site.url))
      : tabs.find((tab) => hostKey(tab.url) === site.host.toLowerCase());
    topRow = siteRow;
  }
  // No destination in mind: fall back to a tab that starts with the query.
  const leadTab = topTab ?? (matches[0]?.score >= STRONG_TAB_SCORE && !literal ? matches[0].tab : null);

  const answer = instantAnswer(query, { rates });
  // Asked for a currency conversion with the feature off: say where it lives.
  const currencyOff = !answer && !settings.currencyConversion && looksLikeCurrency(query);

  const pick = settings.learnFromPicks === false ? null : learnedPick(picks, query, now);
  const learned = pick && learnedResult(pick, { tabs, current });

  // Browser pages and commands. One named in full goes to the very top,
  // pages before commands: "settings" is the browser's, then the palette's.
  const actions = [...browserPages(query).map(pageResult), ...matchCommands(query, current)];
  const named = actions.filter((action) => action.exact);

  const rows = [
    answer && { kind: 'answer', ...answer, hint: 'Copy', plain: true, firm: true },
    learned && { ...learned, firm: true },
    ...named.map((action) => ({ ...action, firm: true })),
    leadTab && tabResult(leadTab),
    !topTab && topRow,
    ...actions.filter((action) => !action.exact),
    ...matches.filter((entry) => entry.tab !== leadTab).map((entry) => tabResult(entry.tab, 'Tabs')),
    !literal && !fileName && urlRow,
    webSearch(query),
    fileName && urlRow,
    currencyOff && {
      kind: 'options',
      title: 'Turn on currency conversion',
      detail: 'Off by default · opens settings',
      icon: 'equals',
      hint: 'Open',
      plain: true,
    },
  ];

  const recent = searchResults(corpus.searches, query);
  rows.push(...recent, ...suggestionResults(suggestions, query, recent));

  // Saved and remembered pages, each list leaving out what's already shown.
  const shown = new Set([...tabs.map((tab) => tab.url), typedUrl, site?.url]);
  for (const list of [
    pageResults(bookmarks, query, { shown, limit: MAX_BOOKMARKS, section: 'Bookmarks' }),
    pageResults(closed, query, { shown, limit: MAX_CLOSED, section: 'Recently closed' }),
    pageResults(corpus.pages, query, { shown, limit: MAX_HISTORY, section: 'History' }),
  ]) {
    rows.push(...list);
    for (const result of list) shown.add(result.pageUrl);
  }

  return withoutRepeats(rows.filter(Boolean), learned);
}

// The row for something the user has picked for this text before. If the
// page is open, it switches to the tab; otherwise it opens the page.
function learnedResult(pick, { tabs, current }) {
  if (pick.kind === 'command') return commandById(pick.command, current);
  if (pick.kind === 'search') return webSearch(pick.text);

  const address = addressKey(pick.url);
  const tab = tabs.find((candidate) => addressKey(candidate.url) === address);
  if (tab) return tabResult(tab);
  const page = pageByUrl(pick.url);
  if (page) return pageResult(page);
  return {
    kind: 'url',
    url: pick.url,
    title: pick.title || prettyUrl(pick.url),
    detail: prettyUrl(pick.url),
    pageUrl: pick.url,
    hint: 'Open',
  };
}

// The learned row is first; drop the same destination from further down.
function withoutRepeats(rows, learned) {
  if (!learned) return rows;
  const key = describePick(learned)?.key;
  let kept = false;
  return rows.filter((row) => {
    if (describePick(row)?.key !== key) return true;
    // A second tab on the same address is still its own row.
    if (row.kind === 'tab' && row.tabId !== learned.tabId) return true;
    if (kept) return false;
    kept = true;
    return true;
  });
}

function webSearch(text) {
  return { ...searchRow(text, 'search'), detail: 'Search the web', plain: true };
}

function searchRow(text, icon, section) {
  return { kind: 'search', text, title: text, icon, hint: 'Search', section };
}

function pageResult(page) {
  return { kind: 'url', url: page.url, title: page.name, detail: page.url, icon: 'browser', hint: 'Open', exact: page.exact };
}

function tabResult(tab, section) {
  return {
    kind: 'tab',
    tabId: tab.id,
    windowId: tab.windowId,
    title: tab.title || prettyUrl(tab.url),
    detail: prettyUrl(tab.url),
    pageUrl: tab.url,
    hint: 'Switch to tab',
    section,
  };
}

// Past searches containing the query, ones that start with it first.
function searchResults(searches, query) {
  const lower = query.toLowerCase();
  return searches
    .map((search) => ({ search, at: search.term.toLowerCase().indexOf(lower) }))
    .filter(({ search, at }) => at >= 0 && search.term.toLowerCase() !== lower)
    .sort((a, b) => Math.sign(a.at) - Math.sign(b.at) || b.search.weight - a.search.weight)
    .slice(0, MAX_SEARCHES)
    .map(({ search }) => searchRow(search.term, 'clock', 'Recent searches'));
}

// Suggestions from the web, minus anything already listed above.
function suggestionResults(suggestions, query, recent) {
  const listed = new Set([query.toLowerCase(), ...recent.map((result) => result.text.toLowerCase())]);
  return suggestions
    .filter((term) => !listed.has(term.toLowerCase()))
    .slice(0, MAX_SUGGESTIONS)
    .map((term) => searchRow(term, 'search', 'Suggestions'));
}

// Bookmarks, recently closed tabs, and history are all lists of
// { title, url, weight?, sessionId? } matched the same way.
function pageResults(pages, query, { shown, limit, section }) {
  return exactFirst(
    pages
      .filter((page) => !shown.has(page.url))
      .map((page) => ({ page, score: score(page.title, page.url, query) }))
      .filter((entry) => entry.score >= MIN_PAGE_SCORE)
  )
    .sort((a, b) => b.score - a.score || (b.page.weight ?? 0) - (a.page.weight ?? 0))
    .slice(0, limit)
    .map(({ page }) => ({
      // A closed tab is restored, with its history, not opened afresh.
      ...(page.sessionId ? { kind: 'restore', sessionId: page.sessionId } : { kind: 'url', url: page.url }),
      title: page.title || prettyUrl(page.url),
      detail: prettyUrl(page.url),
      pageUrl: page.url,
      hint: page.sessionId ? 'Reopen' : 'Open',
      section,
    }));
}

// Typo-forgiving matches are a fallback: if anything matched as typed, the
// near misses are dropped ("react" shouldn't also drag in "reach").
function exactFirst(entries) {
  const exact = entries.filter((entry) => !isTypoScore(entry.score));
  return exact.length ? exact : entries;
}

/** Whether two results point at the same thing, across re-renders. */
export function sameResult(a, b) {
  return (
    a.kind === b.kind &&
    a.tabId === b.tabId &&
    a.url === b.url &&
    a.text === b.text &&
    a.command === b.command &&
    a.sessionId === b.sessionId
  );
}
