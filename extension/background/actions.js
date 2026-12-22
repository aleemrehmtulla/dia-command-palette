// Carries out the result the user picked. This runs in the service worker
// rather than the palette because the palette is torn down first.

import { savePick } from '../shared/learning.js';
import { dismissPalette, isTopLevel } from './overlay.js';

export async function runAction({ item, from, query, learn }, sender) {
  const fromPopup = isTopLevel(sender);
  const origin = from ? await chrome.tabs.get(from).catch(() => null) : null;
  const windowId = origin?.windowId;

  await dismissPalette(sender);

  try {
    if (Object.hasOwn(ACTIONS, item.kind)) await ACTIONS[item.kind](item, { windowId, fromPopup, origin });
  } catch (error) {
    console.warn('Dia Command Palette:', error);
  }

  // Remember what was picked for what was typed (the palette only sends
  // `learn` when the user has left learning on).
  if (learn && query) await savePick(query, learn).catch(() => {});
}

const ACTIONS = {
  async tab(item) {
    await chrome.tabs.update(item.tabId, { active: true });
    await chrome.windows.update(item.windowId, { focused: true });
  },

  url(item, { windowId }) {
    return openTab(windowId, item.url);
  },

  options() {
    return chrome.runtime.openOptionsPage();
  },

  restore(item) {
    return chrome.sessions.restore(item.sessionId);
  },

  command(item, context) {
    return Object.hasOwn(COMMANDS, item.command) ? COMMANDS[item.command](context) : undefined;
  },

  newtab(_item, { windowId }) {
    return openTab(windowId);
  },

  async search(item, { windowId, fromPopup }) {
    if (!fromPopup) {
      await chrome.search.query({ text: item.text, disposition: 'NEW_TAB' });
      return;
    }
    // From the popup, "new tab" would be relative to the popup window, so
    // create the tab in the original window and search inside it.
    const tab = await openTab(windowId);
    await chrome.search.query({ text: item.text, tabId: tab.id });
  },
};

// Tab commands act on `origin`, the tab the palette was opened over.
const COMMANDS = {
  'palette-settings': () => chrome.runtime.openOptionsPage(),
  'new-tab': (context) => ACTIONS.newtab(null, context),
  'new-window': () => chrome.windows.create({}),
  'reopen-tab': () => chrome.sessions.restore(),
  'copy-url': () => {}, // the palette already copied it
  'duplicate-tab': ({ origin }) => origin && chrome.tabs.duplicate(origin.id),
  'pin-tab': ({ origin }) => origin && chrome.tabs.update(origin.id, { pinned: !origin.pinned }),
  'mute-tab': ({ origin }) => origin && chrome.tabs.update(origin.id, { muted: !origin.mutedInfo?.muted }),
  'close-tab': ({ origin }) => origin && chrome.tabs.remove(origin.id),
  async 'close-other-tabs'({ origin }) {
    if (!origin) return;
    const tabs = await chrome.tabs.query({ windowId: origin.windowId, pinned: false });
    await chrome.tabs.remove(tabs.filter((tab) => tab.id !== origin.id).map((tab) => tab.id));
  },
};

/** Opens a tab in the window the palette was opened from, and brings it forward. */
async function openTab(windowId, url) {
  const tab = await chrome.tabs.create({ url, windowId });
  if (windowId) await chrome.windows.update(windowId, { focused: true });
  return tab;
}
