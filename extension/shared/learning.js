// Learning from what the user picks.
//
// Each time a result is opened, the palette remembers "typed this, picked
// that". Once the same choice has been made a couple of times it becomes the
// first row for that text, whatever the usual ranking would have said.
// Everything is kept in this browser's local storage and nowhere else.

import { addressKey } from '../palette/match.js';
import { DAY } from './duration.js';

const STORAGE_KEY = 'picks';
const MAX_PICKS = 400;
// A pick counts for half as much after a month without being repeated.
const HALF_LIFE_MS = 30 * DAY;
// "A couple of repeats": one pick is a coincidence, two is a habit. Set a
// little under two so that two picks still count after some days of fading.
const PROMOTE_AT = 1.5;
// Text still being typed counts toward what was learned for the longer text
// ("c" on the way to a learned "cl"), at half strength.
const PREFIX_SHARE = 0.5;

/**
 * What to remember about a result, or null if it isn't worth learning
 * (an instant answer, reopening a closed tab).
 * @returns {{ kind: 'page' | 'search' | 'command', key: string } | null}
 */
export function describePick(result) {
  if (result.kind === 'search') {
    return { kind: 'search', key: `search:${result.text.toLowerCase()}`, text: result.text };
  }
  if (result.kind === 'command') {
    return { kind: 'command', key: `command:${result.command}`, command: result.command };
  }
  if (result.kind === 'tab' || result.kind === 'url') {
    const url = result.url ?? result.pageUrl;
    if (!url) return null;
    return { kind: 'page', key: `page:${addressKey(url)}`, url, title: result.title };
  }
  return null;
}

/** Returns a new list with this pick added or strengthened. */
export function recordPick(picks, query, pick, now = Date.now()) {
  const typed = normalize(query);
  if (!typed || !pick) return picks;

  const existing = picks.find((entry) => entry.q === typed && entry.key === pick.key);
  const others = picks.filter((entry) => entry !== existing);
  const count = existing ? strength(existing, now) + 1 : 1;
  return [{ ...pick, q: typed, n: count, t: now }, ...others].slice(0, MAX_PICKS);
}

/** The pick to promote for this text, or null if nothing has been learned. */
export function learnedPick(picks, query, now = Date.now()) {
  const typed = normalize(query);
  if (!typed) return null;

  const tally = new Map();
  for (const entry of picks) {
    const share = entry.q === typed ? 1 : entry.q.startsWith(typed) ? PREFIX_SHARE : 0;
    if (!share) continue;
    const total = (tally.get(entry.key)?.total ?? 0) + strength(entry, now) * share;
    tally.set(entry.key, { total, entry });
  }

  let best = null;
  for (const candidate of tally.values()) {
    if (candidate.total >= PROMOTE_AT && candidate.total > (best?.total ?? 0)) best = candidate;
  }
  return best?.entry ?? null;
}

function strength(entry, now) {
  return entry.n * 0.5 ** (Math.max(0, now - entry.t) / HALF_LIFE_MS);
}

function normalize(query) {
  return (query || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// ---------- storage ----------

export async function loadPicks() {
  try {
    const stored = (await chrome.storage.local.get({ [STORAGE_KEY]: [] }))[STORAGE_KEY];
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export async function savePick(query, pick) {
  const picks = recordPick(await loadPicks(), query, pick);
  await chrome.storage.local.set({ [STORAGE_KEY]: picks });
}

export function clearPicks() {
  return chrome.storage.local.remove(STORAGE_KEY);
}
