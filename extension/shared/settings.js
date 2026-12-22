// User settings, shared by the palette and the options page.
// Stored locally; nothing here syncs or leaves the browser.

export const DEFAULT_SETTINGS = {
  // 'system' follows the browser; 'light' and 'dark' override it.
  theme: 'system',
  // Remember what was picked for what was typed, and put it first next time.
  learnFromPicks: true,
  // Off by default: when on, typed text is sent to the suggestion provider.
  webSuggestions: false,
  suggestionProvider: 'google',
  // Off by default: when on, a table of exchange rates is downloaded.
  currencyConversion: false,
};

export async function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...(await chrome.storage.local.get(DEFAULT_SETTINGS)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Pins this document to light or dark; anything else follows the system. */
export function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

export function saveSettings(changes) {
  return chrome.storage.local.set(changes);
}
