// Pure text helpers: URL display, query parsing, and scoring.

import { isTypoOf } from './fuzzy.js';

/** `https://www.example.com/a` → `example.com/a` */
export function prettyUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return url;
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return parsed.host.replace(/^www\./, '') + path;
  } catch {
    return url || '';
  }
}

export function tokenize(query) {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

// Two URLs are the same destination if they agree once scheme, "www.", case,
// and a trailing slash are ignored.
export function addressKey(url) {
  return prettyUrl(url).toLowerCase().replace(/\/$/, '');
}

/** The host of an address already shortened by prettyUrl: `example.com/a` → `example.com` */
export function hostOf(pretty) {
  const slash = pretty.indexOf('/');
  return slash < 0 ? pretty : pretty.slice(0, slash);
}

export function hostKey(url) {
  return hostOf(addressKey(url));
}

export function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Matches lower-case text that has a word starting with `needle`. */
export function wordStart(needle) {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(needle)}`);
}

// Scores for a match that only works if a typed word is read as a typo.
// Both sit below every exact match on the same part of the page.
const TYPO_IN_TITLE = 45;
const TYPO_IN_ADDRESS = 35;

/**
 * Scores a page against a query. Every token must appear in the title or
 * URL; 0 means no match. Prefix and word-start matches rank highest, and a
 * match that needs a typo forgiven ranks lowest.
 */
export function score(title, url, query) {
  const tokens = tokenize(query);
  const lowerTitle = (title || '').toLowerCase();
  const lowerUrl = prettyUrl(url).toLowerCase();
  const haystack = `${lowerTitle} ${lowerUrl}`;
  if (!tokens.every((token) => haystack.includes(token))) return typoScore(tokens, lowerTitle, lowerUrl);

  const needle = query.toLowerCase();
  if (lowerTitle.startsWith(needle)) return 100;
  if (lowerUrl.startsWith(needle)) return 90;
  if (wordStart(needle).test(lowerTitle)) return 70;
  if (lowerTitle.includes(needle)) return 50;
  if (lowerUrl.includes(needle)) return 40;
  return 20;
}

export function isTypoScore(value) {
  return value === TYPO_IN_TITLE || value === TYPO_IN_ADDRESS;
}

// "gihtub pulls" still finds the GitHub pull requests tab: each word has to
// be on the page either as typed or as a near miss of a word there.
function typoScore(tokens, title, url) {
  const titleWords = wordsOf(title);
  const urlWords = wordsOf(url);
  const found = (token, text, words) => text.includes(token) || words.some((word) => isTypoOf(token, word));

  if (tokens.every((token) => found(token, title, titleWords))) return TYPO_IN_TITLE;
  if (tokens.every((token) => found(token, title, titleWords) || found(token, url, urlWords))) return TYPO_IN_ADDRESS;
  return 0;
}

// Splitting is the slow part and the same pages are scored on every
// keystroke, so remember the words for each piece of text.
const wordCache = new Map();
function wordsOf(text) {
  let words = wordCache.get(text);
  if (!words) {
    words = text.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4);
    wordCache.set(text, words);
  }
  return words;
}

// "node.js" and "readme.md" have the shape of an address, but are far more
// often something to search for. Only a bare name.extension counts: anything
// with a path, a port, or a subdomain is still an address.
const FILE_NAME =
  /^[^\s./:]+\.(?:[cm]?js|jsx|tsx?|json|md|txt|py|rb|rs|go|java|cpp|php|sh|s?css|html?|xml|ya?ml|toml|csv|pdf|png|jpe?g|gif|svg|zip|log|lock|sql)$/i;

export function looksLikeFileName(query) {
  return FILE_NAME.test(query);
}

/** Returns a navigable URL if the query looks like one, otherwise null. */
export function toUrl(query) {
  if (/\s/.test(query)) return null;
  // Any explicit scheme is taken as given: https://, chrome://, file://.
  if (/^[a-z][a-z0-9+.-]*:\/\/\S/i.test(query)) return query;
  if (/^localhost(:\d+)?([/?#].*)?$/i.test(query)) return `http://${query}`;
  if (/^(\d{1,3}\.){3}\d{1,3}(:\d+)?([/?#].*)?$/.test(query)) return `http://${query}`;
  if (/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(query)) return `https://${query}`;
  return null;
}
