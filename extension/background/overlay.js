// Shows and hides the palette.
//
// On normal pages the palette is an extension iframe injected over the page.
// On pages extensions can't touch (new tab, settings, the Web Store) it falls
// back to a small centred popup window that loads the same document.

import { admissionKey } from '../shared/admission.js';
import { loadSettings } from '../shared/settings.js';

export const PALETTE_URL = chrome.runtime.getURL('palette/index.html');
const HOST_ID = 'dia-command-palette-host';
const POPUP_SIZE = { width: 720, height: 468 };

export async function togglePalette() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const { theme } = await loadSettings();
  if (!tab) return openPopup(null, theme);

  // The fallback window is already open and focused: the shortcut closes it.
  if (tab.url?.startsWith(PALETTE_URL)) return closeTopLevel(tab);

  const key = await issueKey();
  try {
    const [{ result: opened }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      injectImmediately: true,
      func: toggleOverlayInPage,
      args: [PALETTE_URL, HOST_ID, tab.id, theme, key],
    });
    if (!opened) await revokeKey(key);
  } catch (error) {
    // Only browser-internal pages should end up here.
    console.info('Dia Command Palette: using the popup window.', error?.message);
    await openPopup(tab, theme, key);
  }
}

/** Closes whichever surface the message came from. */
export async function dismissPalette(sender) {
  const tab = sender.tab;
  if (!tab) return;
  if (isTopLevel(sender)) return closeTopLevel(tab);

  await chrome.scripting
    .executeScript({
      target: { tabId: tab.id },
      func: (hostId) => document.getElementById(hostId)?.remove(),
      args: [HOST_ID],
    })
    .catch(() => {});
}

/** The popup is a top-level document; the overlay is a subframe. */
export function isTopLevel(sender) {
  return sender.frameId === 0;
}

// The palette document can also end up as an ordinary tab (from history, a
// bookmark, a link). Only the fallback popup owns its whole window.
async function closeTopLevel(tab) {
  const win = await chrome.windows.get(tab.windowId).catch(() => null);
  const closing = win?.type === 'popup' ? chrome.windows.remove(tab.windowId) : chrome.tabs.remove(tab.id);
  await closing.catch(() => {});
}

// The palette document is web-accessible, so any page could frame it. It only
// comes to life when its address carries a key issued here; see
// shared/admission.js.
async function issueKey() {
  const key = crypto.randomUUID();
  await chrome.storage.session.set({ [admissionKey(key)]: true });
  return key;
}

function revokeKey(key) {
  return chrome.storage.session.remove(admissionKey(key));
}

// Serialised and run inside the page, so it can't reference anything outside
// its own body. Returns whether the overlay is now open.
function toggleOverlayInPage(paletteUrl, hostId, tabId, theme, key) {
  const existing = document.getElementById(hostId);
  if (existing) {
    existing.remove();
    return false;
  }

  const host = document.createElement('div');
  host.id = hostId;
  host.style.cssText =
    'all:initial;display:block;position:fixed;inset:0;width:100vw;height:100vh;' +
    'margin:0;padding:0;border:0;background:transparent;overflow:hidden;z-index:2147483647;';

  const frame = document.createElement('iframe');
  // "system" is settled here, against the browser's own preference, and the
  // palette is told the answer. The frame's `color-scheme` has to match the
  // palette document's, or the browser paints an opaque canvas behind it.
  const scheme =
    theme === 'light' || theme === 'dark'
      ? theme
      : matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  frame.src = `${paletteUrl}?mode=frame&from=${tabId}&theme=${scheme}&key=${key}`;
  frame.allow = 'clipboard-write'; // for copying an instant answer
  frame.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;border:0;margin:0;' +
    `background:transparent;color-scheme:${scheme};`;

  host.attachShadow({ mode: 'closed' }).append(frame);
  document.documentElement.append(host);

  // The top layer keeps the palette above modals and fullscreen elements.
  try {
    host.popover = 'manual';
    host.showPopover();
  } catch {}

  frame.focus();
  frame.addEventListener('load', () => frame.focus());
  return true;
}

async function openPopup(tab, theme, key) {
  key ??= await issueKey();
  let left;
  let top;
  try {
    const win = await chrome.windows.get(tab ? tab.windowId : chrome.windows.WINDOW_ID_CURRENT);
    left = Math.round(win.left + (win.width - POPUP_SIZE.width) / 2);
    top = Math.round(win.top + Math.max(60, (win.height - POPUP_SIZE.height) / 3));
  } catch {}

  await chrome.windows.create({
    url: `${PALETTE_URL}?mode=popup&from=${tab ? tab.id : ''}&theme=${theme}&key=${key}`,
    type: 'popup',
    focused: true,
    ...POPUP_SIZE,
    left,
    top,
  });
}
