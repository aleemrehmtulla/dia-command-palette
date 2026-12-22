// Reads from the browser: open tabs, history, bookmarks, and closed tabs.

import { DAY } from '../shared/duration.js';
import { buildCorpus } from './corpus.js';

const EXTENSION_ORIGIN = chrome.runtime.getURL('');
const HISTORY_DAYS = 90;
const HISTORY_LIMIT = 3000;

/** Open tabs, most recently used first, without the tab the palette is on. */
export async function loadTabs(currentTabId) {
  const tabs = await chrome.tabs.query({ windowType: 'normal' });
  return tabs
    .filter((tab) => tab.id !== currentTabId && !(tab.url || '').startsWith(EXTENSION_ORIGIN))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
}

export function loadCurrentTab(currentTabId) {
  if (!currentTabId) return Promise.resolve(null);
  return chrome.tabs.get(currentTabId).catch(() => null);
}

// The history corpus is kept for the browser session, so the palette has it
// the instant it opens instead of re-reading 90 days of history each time.
// Session storage lives in memory: nothing extra is written to disk.
const CORPUS_KEY = 'historyCorpus';

/** The corpus from the last time it was built this session, or null. */
export async function cachedCorpus() {
  try {
    const corpus = (await chrome.storage.session.get(CORPUS_KEY))[CORPUS_KEY];
    return Array.isArray(corpus?.pages) && Array.isArray(corpus?.searches) ? corpus : null;
  } catch {
    return null;
  }
}

/**
 * Reads recent history, builds the corpus, and keeps it for next time.
 * Everything typed is matched against this in memory, so results never wait
 * on the browser.
 */
export async function freshCorpus() {
  const entries = await chrome.history.search({
    text: '',
    startTime: Date.now() - HISTORY_DAYS * DAY,
    maxResults: HISTORY_LIMIT,
  });
  const corpus = buildCorpus(entries);
  chrome.storage.session?.set({ [CORPUS_KEY]: corpus }).catch(() => {});
  return corpus;
}

/** Every bookmark, flattened: [{ title, url }]. */
export async function loadBookmarks() {
  try {
    const pages = [];
    const walk = (nodes) => {
      for (const node of nodes) {
        // A bookmarklet is a script, not a page: the browser won't open it in a tab.
        if (node.url && !/^(javascript|data):/i.test(node.url)) pages.push({ title: node.title, url: node.url });
        if (node.children) walk(node.children);
      }
    };
    walk(await chrome.bookmarks.getTree());
    return pages;
  } catch {
    return [];
  }
}

/** Recently closed tabs, newest first: [{ title, url, sessionId }]. */
export async function loadClosedTabs() {
  try {
    const sessions = await chrome.sessions.getRecentlyClosed();
    return sessions
      .flatMap((session) => (session.tab ? [session.tab] : session.window?.tabs ?? []))
      .filter((tab) => tab.url && tab.sessionId)
      .map((tab) => ({ title: tab.title, url: tab.url, sessionId: tab.sessionId }));
  } catch {
    return [];
  }
}

/** Favicon served by the browser's own cache (needs the "favicon" permission). */
export function cachedFaviconUrl(pageUrl) {
  return `${EXTENSION_ORIGIN}_favicon/?pageUrl=${encodeURIComponent(pageUrl || '')}&size=32`;
}
