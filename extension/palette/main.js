// Palette controller: owns state, handles input, and talks to the service
// worker. Loaded both inside the in-page overlay and the fallback popup.

import { complete } from './complete.js';
import { EMPTY_CORPUS } from './corpus.js';
import { ICONS } from './icons.js';
import { loadRates } from './rates.js';
import { buildResults, sameResult } from './results.js';
import { toUrl } from './match.js';
import { cachedCorpus, freshCorpus, loadBookmarks, loadClosedTabs, loadCurrentTab, loadTabs } from './sources.js';
import { fetchSuggestions } from './suggest.js';
import { admit } from '../shared/admission.js';
import { describePick, loadPicks } from '../shared/learning.js';
import { DEFAULT_SETTINGS, applyTheme, loadSettings } from '../shared/settings.js';
import { markSelected, renderCompletion, renderFooter, renderResults, rowAt } from './view.js';

const params = new URLSearchParams(location.search);

// Framed or linked to by a web page rather than opened by the extension:
// show nothing and listen to nothing.
if (!(await admit(params.get('key')))) {
  document.body.replaceChildren();
  throw new Error('Dia Command Palette: not opened by the extension.');
}

const mode = params.get('mode') === 'frame' ? 'frame' : 'popup';
const currentTabId = Number(params.get('from')) || null;

// The overlay is told which theme to use, so it never flashes the wrong one.
// Without that (the popup on "system") the stylesheet follows the system.
applyTheme(params.get('theme'));

const input = document.getElementById('query');
const ghost = document.getElementById('completion');
const list = document.getElementById('results');

const state = {
  tabs: [],
  current: null, // the tab the palette was opened over
  corpus: EMPTY_CORPUS,
  bookmarks: [],
  closed: [],
  picks: [], // what the user chose for what they typed, see shared/learning.js
  settings: DEFAULT_SETTINGS,
  suggestions: [], // from the web; stays empty unless the user opted in
  rates: null, // exchange rates; stays null unless the user opted in
  results: [],
  selected: 0,
  completion: null,
  moved: false, // has the user moved the selection since they last typed?
  confirming: null, // a command waiting for a second Enter, see askFirst()
  composing: false,
  closing: false,
};

const query = () => input.value.trim();

// ---------- rendering ----------

function render({ keepSelection = false } = {}) {
  // Data arriving in the background only holds the selection in place once
  // the user has actually moved it; otherwise the top result stays selected.
  keepSelection &&= state.moved;
  const previous = state.results[state.selected];
  state.results = buildResults({
    query: query(),
    tabs: state.tabs,
    corpus: state.corpus,
    suggestions: state.suggestions,
    settings: state.settings,
    rates: state.rates,
    bookmarks: state.bookmarks,
    closed: state.closed,
    picks: state.picks,
    current: state.current,
  }).map(askFirst);

  const kept = keepSelection && previous ? state.results.findIndex((r) => sameResult(r, previous)) : -1;
  if (kept >= 0) state.selected = kept;
  else if (keepSelection) state.selected = Math.max(0, Math.min(state.selected, state.results.length - 1));
  else state.selected = 0;

  renderResults(list, state.results, { selected: state.selected, query: query() });
  input.setAttribute('aria-activedescendant', state.results.length ? `result-${state.selected}` : '');
  if (!keepSelection) list.scrollTop = 0;
  updateCompletion();
}

// A command that can't be undone in one step asks before it runs: the first
// Enter turns its row into a question, the second carries it out. Typing or
// moving away withdraws the question.
function askFirst(result) {
  if (!result.confirm || result.command !== state.confirming) return result;
  const count = state.tabs.filter((tab) => tab.windowId === state.current?.windowId && !tab.pinned).length;
  return {
    ...result,
    title: `Close ${count} other ${count === 1 ? 'tab' : 'tabs'}?`,
    detail: 'Press return again to confirm',
    hint: 'Confirm',
    plain: true,
    confirmed: true,
  };
}

function select(index, { scroll = true } = {}) {
  const count = state.results.length;
  if (!count) return;
  const next = (index + count) % count;
  if (next === state.selected) return;
  if (state.confirming) {
    state.confirming = null;
    state.moved = true;
    state.selected = next;
    return render({ keepSelection: true });
  }

  markSelected(state.selected, false);
  state.moved = true;
  state.selected = next;
  markSelected(next, true);
  input.setAttribute('aria-activedescendant', `result-${next}`);

  if (!scroll) return;
  if (next === 0) list.scrollTop = 0;
  else rowAt(next).scrollIntoView({ block: 'nearest' });
}

// ---------- inline completion ----------

// Only offered with the caret at the end of the text, and only while the
// text fits the field (the ghost can't follow a scrolled input).
function canComplete() {
  const end = input.value.length;
  return (
    !state.composing &&
    input.selectionStart === end &&
    input.selectionEnd === end &&
    input.scrollWidth <= input.clientWidth
  );
}

function updateCompletion() {
  state.completion = canComplete() ? complete(input.value, state) : null;
  renderCompletion(ghost, input.value, state.completion?.rest);
}

function acceptCompletion() {
  if (!state.completion) return false;
  input.value = state.completion.value;
  state.moved = false;
  refreshSuggestions();
  render();
  return true;
}

// ---------- web suggestions (opt-in) ----------

const SUGGEST_DELAY_MS = 120;
const SUGGEST_MIN_LENGTH = 2;
let suggestTimer;
let suggestRequest;

function refreshSuggestions() {
  clearTimeout(suggestTimer);
  suggestRequest?.abort();
  if (!state.settings.webSuggestions) return;

  const text = query();
  const lower = text.toLowerCase();
  // Keep what still fits while the next answer is on its way, so the list
  // doesn't flicker on every keystroke.
  state.suggestions = state.suggestions.filter((term) => term.toLowerCase().startsWith(lower));

  // Nothing is sent once the text reads as an address. The letters typed
  // before it did ("mybank" on the way to "mybank.com") already were.
  if (text.length < SUGGEST_MIN_LENGTH || toUrl(text) || looksLikeAddress(text)) {
    state.suggestions = [];
    return;
  }

  suggestTimer = setTimeout(async () => {
    const request = (suggestRequest = new AbortController());
    const suggestions = await fetchSuggestions(text, state.settings.suggestionProvider, request.signal);
    if (request.signal.aborted || text !== query()) return; // a newer keystroke won
    state.suggestions = suggestions;
    render({ keepSelection: true });
  }, SUGGEST_DELAY_MS);
}

// A single word with a dot or slash is probably the start of an address.
function looksLikeAddress(text) {
  return !/\s/.test(text) && /[./:]/.test(text);
}

// ---------- actions ----------

function close() {
  if (state.closing) return;
  state.closing = true;
  chrome.runtime.sendMessage({ type: 'close' });
}

// `typed` is what the user actually typed, which is what gets learned from:
// it differs from the field when Enter accepted an inline completion.
async function open(result, typed = query()) {
  if (!result || state.closing) return;
  if (result.confirm && !result.confirmed) {
    state.confirming = result.command;
    state.moved = true; // hold the selection on the question
    return render({ keepSelection: true });
  }
  state.closing = true;

  // Copying happens here, inside the keypress or click, so it counts as
  // user-initiated; everything else is carried out by the service worker.
  const toCopy = result.kind === 'answer' ? result.value : result.command === 'copy-url' ? state.current?.url : null;
  if (toCopy) await copy(toCopy);

  const { kind, tabId, windowId, url, text, command, sessionId } = result;
  chrome.runtime.sendMessage({
    type: 'act',
    from: currentTabId,
    item: { kind, tabId, windowId, url, text, command, sessionId },
    query: typed,
    learn: state.settings.learnFromPicks ? describePick(result) : null,
  });
}

// Enter with a grey completion showing means "yes, that": finish the text
// and open what it leads to. A first row the palette is sure of (an answer,
// a learned pick, something named in full) wins instead, and so does any row
// the user moved to themselves.
function openSelected() {
  const completion = state.completion;
  const selected = state.results[state.selected];
  if (!completion || state.moved || selected?.firm) return open(selected);

  const typed = query();
  input.value = completion.value;
  render();
  const value = completion.value.toLowerCase();
  const wanted = {
    search: (result) => result.kind === 'search' && result.text.toLowerCase() === value,
    title: (result) => (result.kind === 'tab' || result.kind === 'url') && result.title.toLowerCase() === value,
  }[completion.kind];
  open((wanted && state.results.find(wanted)) ?? state.results[0], typed);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // The async clipboard can be unavailable inside a framed page; the older
    // selection-based copy works anywhere a keypress does.
    const scratch = document.createElement('textarea');
    scratch.value = text;
    scratch.style.cssText = 'position:fixed;opacity:0;';
    document.body.append(scratch);
    scratch.select();
    document.execCommand('copy');
    scratch.remove();
  }
}

// Shift is often still down when a capital letter gets backspaced. While
// there's text and the selection hasn't been moved since it was typed,
// ⇧⌫ is left to delete a character as usual.
function canCloseTab() {
  return !input.value || state.moved;
}

function closeSelectedTab() {
  const result = state.results[state.selected];
  if (result?.kind !== 'tab') return;
  state.tabs = state.tabs.filter((tab) => tab.id !== result.tabId);
  state.moved = true; // stay where the closed tab was
  render({ keepSelection: true });
  chrome.tabs.remove(result.tabId).catch(() => {});
}

// ---------- events ----------

input.addEventListener('input', () => {
  state.moved = false;
  state.confirming = null;
  refreshSuggestions();
  render();
});
input.addEventListener('compositionstart', () => {
  state.composing = true;
  updateCompletion();
});
input.addEventListener('compositionend', () => {
  state.composing = false;
  updateCompletion();
});

// Moving the caret away from the end withdraws the completion.
document.addEventListener('selectionchange', updateCompletion);

document.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  const ctrl = event.ctrlKey && !event.metaKey && !event.altKey;
  const plain = !event.shiftKey && !event.metaKey && !event.altKey && !event.ctrlKey;
  const { key } = event;

  const handlers = [
    // Tab finishes the completion if there is one, otherwise moves down.
    [key === 'Tab' && !event.shiftKey, () => acceptCompletion() || select(state.selected + 1)],
    [key === 'ArrowRight' && plain && Boolean(state.completion), acceptCompletion],
    [key === 'ArrowDown' || (ctrl && key === 'n'), () => select(state.selected + 1)],
    [key === 'ArrowUp' || (ctrl && key === 'p') || (key === 'Tab' && event.shiftKey), () => select(state.selected - 1)],
    [key === 'Enter', openSelected],
    [key === 'Escape', close],
    [key === 'Backspace' && event.shiftKey && canCloseTab(), closeSelectedTab],
  ];

  const match = handlers.find(([matches]) => matches);
  if (!match) return;
  event.preventDefault();
  match[1]();
});

// Hover selects only on real pointer movement, so a re-render under a resting
// cursor doesn't steal the keyboard selection.
list.addEventListener('mousemove', (event) => {
  const row = event.target.closest('.row');
  if (row) select(Number(row.dataset.index), { scroll: false });
});

list.addEventListener('click', (event) => {
  const row = event.target.closest('.row');
  if (row) open(state.results[Number(row.dataset.index)]);
});

document.addEventListener('mousedown', (event) => {
  if (!event.target.closest('.panel')) close();
  else if (event.target !== input) event.preventDefault(); // keep focus in the input
});

if (mode === 'popup') {
  window.addEventListener('blur', close);
} else {
  document.addEventListener('visibilitychange', () => {
    // Ignore visibility flicker while the frame is still being attached.
    if (document.hidden && performance.now() > 400) close();
  });
}

window.addEventListener('focus', () => input.focus());

// ---------- start ----------

document.documentElement.classList.add(`mode-${mode}`);
document.getElementById('search-icon').innerHTML = ICONS.search;
renderFooter(document.getElementById('footer'));
input.value = params.get('q') || '';
input.focus();

loadSettings().then(async (settings) => {
  state.settings = settings;
  if (mode === 'popup') applyTheme(settings.theme);
  refreshSuggestions();
  render({ keepSelection: true });
  if (!settings.currencyConversion) return;
  state.rates = await loadRates();
  render({ keepSelection: true });
});

const update = (key) => (value) => {
  state[key] = value;
  render({ keepSelection: true });
};
// Tabs first so the list appears at once; history fills in behind it.
loadTabs(currentTabId).then(update('tabs'));
loadCurrentTab(currentTabId).then(update('current'));
loadPicks().then(update('picks'));
loadBookmarks().then(update('bookmarks'));
loadClosedTabs().then(update('closed'));

// History: last session's corpus straight away, then a fresh one behind it.
let historyIsFresh = false;
cachedCorpus().then((corpus) => {
  if (corpus && !historyIsFresh) update('corpus')(corpus);
});
freshCorpus()
  .then((corpus) => {
    historyIsFresh = true;
    update('corpus')(corpus);
  })
  .catch((error) => console.warn('Dia Command Palette: history unavailable.', error));
