// DOM rendering. Knows nothing about where results come from.

import { ICONS, keycap } from './icons.js';
import { escapeRegExp, tokenize } from './match.js';
import { cachedFaviconUrl } from './sources.js';

const FOOTER_HINTS = [
  { keys: ['arrowUp', 'arrowDown'], label: 'Navigate' },
  { keys: ['return'], label: 'Open' },
  { keys: ['shift', 'backspace'], label: 'Close tab' },
  { keys: ['esc'], label: 'Dismiss' },
];

export function renderFooter(footer) {
  for (const { keys, label } of FOOTER_HINTS) {
    const hint = document.createElement('span');
    hint.className = 'footer__hint';
    hint.append(...keys.map(keycap), label);
    footer.append(hint);
  }
}

/**
 * Draws the inline completion behind the input: an invisible copy of what's
 * typed, to push the suggestion into place, then the suggestion and a Tab cap.
 */
export function renderCompletion(ghost, typed, rest) {
  ghost.textContent = '';
  if (!rest) return;

  const spacer = document.createElement('span');
  spacer.className = 'search__completion-typed';
  spacer.textContent = typed;

  const suggestion = document.createElement('span');
  suggestion.textContent = rest;

  ghost.append(spacer, suggestion, keycap('tab'));
}

export function renderResults(list, results, { selected, query }) {
  const tokens = tokenize(query);
  list.textContent = '';

  let section = null;
  results.forEach((result, index) => {
    if (result.section && result.section !== section) list.append(sectionLabel(result.section));
    section = result.section ?? null;
    list.append(row(result, index, index === selected, tokens));
  });
}

export function rowAt(index) {
  return document.getElementById(`result-${index}`);
}

export function markSelected(index, isSelected) {
  const element = rowAt(index);
  if (!element) return;
  element.classList.toggle('row--selected', isSelected);
  element.setAttribute('aria-selected', String(isSelected));
}

function sectionLabel(text) {
  const label = document.createElement('div');
  label.className = 'section';
  label.textContent = text;
  return label;
}

function row(result, index, isSelected, tokens) {
  const element = document.createElement('div');
  element.id = `result-${index}`;
  element.className = 'row';
  element.classList.toggle('row--selected', isSelected);
  element.setAttribute('role', 'option');
  element.setAttribute('aria-selected', String(isSelected));
  element.dataset.index = index;

  const title = document.createElement('span');
  title.className = 'row__title';
  // `plain` rows show the query itself, so highlighting it adds nothing.
  title.append(result.plain ? result.title : highlight(result.title, tokens));

  const hint = document.createElement('span');
  hint.className = 'row__hint';
  hint.append(result.hint, keycap('return'));

  element.append(icon(result), title);
  if (result.detail) {
    const detail = document.createElement('span');
    detail.className = 'row__detail';
    detail.textContent = result.detail;
    element.append(detail);
  }
  element.append(hint);
  return element;
}

function icon(result) {
  const wrap = document.createElement('span');
  wrap.className = 'row__icon';
  if (result.icon) {
    wrap.innerHTML = ICONS[result.icon];
    return wrap;
  }

  // Always the browser's own cache, never the site itself.
  const image = document.createElement('img');
  image.alt = '';
  image.src = cachedFaviconUrl(result.pageUrl);
  image.onerror = () => (wrap.innerHTML = ICONS.globe);
  wrap.append(image);
  return wrap;
}

function highlight(text, tokens) {
  const fragment = document.createDocumentFragment();
  if (!tokens.length) {
    fragment.append(text);
    return fragment;
  }

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) fragment.append(text.slice(cursor, match.index));
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    fragment.append(mark);
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  return fragment;
}
