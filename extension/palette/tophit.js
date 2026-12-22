// The top hit: the one site the user most likely means, promoted above
// "search the web". Typing "claude" should offer claude.ai, not a search for
// the word, provided history says they actually go there.

import { isTypoOf } from './fuzzy.js';
import { hostOf, wordStart } from './match.js';

const MIN_QUERY_LENGTH = 2;
// Roughly "a handful of recent visits". Below this, a match is a coincidence
// and searching is the safer first answer.
const MIN_WEIGHT = 3;

/** @returns {{ url, host, title, weight, byTitle? } | null} */
export function topSite(query, pages) {
  const lower = query.toLowerCase();
  if (lower.length < MIN_QUERY_LENGTH) return null;
  return siteByHost(lower, pages) ?? pageByTitle(lower, pages);
}

// "claude" → claude.ai, "git" → github.com. Every page on a host counts
// toward that host, and the destination is the site's front door.
function siteByHost(lower, pages) {
  if (/[\s/]/.test(lower)) return null;

  const collect = (matches) => {
    const hosts = new Map();
    for (const page of pages) {
      const host = hostOf(page.pretty);
      if (!matches(host.toLowerCase())) continue;
      const site = hosts.get(host) ?? { host, weight: 0, root: null };
      site.weight += page.weight;
      if (page.pretty === host) site.root = page;
      hosts.set(host, site);
    }
    return heaviest(hosts.values());
  };

  // As typed first; failing that, as a misspelling of the site's name
  // ("cluade" → claude.ai, "gihtub" → github.com).
  const best =
    collect((host) => host.startsWith(lower)) ?? collect((host) => isTypoOf(lower, host.split('.')[0]));
  if (!best || best.weight < MIN_WEIGHT) return null;
  return {
    url: best.root?.url ?? `https://${best.host}`,
    host: best.host,
    title: best.root?.title || '',
    weight: best.weight,
  };
}

// "gmail" → the Gmail inbox, whose address doesn't contain the word at all.
// A title that starts with the query is taken at the normal bar; a title that
// merely has a word starting with it ("Inbox - Gmail") needs twice the weight.
function pageByTitle(lower, pages) {
  const startsWord = wordStart(lower);
  const best = heaviest(
    pages.filter((page) => {
      const title = page.title.toLowerCase();
      if (title.startsWith(lower)) return page.weight >= MIN_WEIGHT;
      return startsWord.test(title) && page.weight >= 2 * MIN_WEIGHT;
    })
  );
  return best && { url: best.url, host: best.pretty, title: best.title, weight: best.weight, byTitle: true };
}

function heaviest(items) {
  let best = null;
  for (const item of items) if (!best || item.weight > best.weight) best = item;
  return best;
}
