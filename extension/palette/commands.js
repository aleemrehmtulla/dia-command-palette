// Things the palette can do, as opposed to places it can go: "duplicate tab",
// "reopen closed tab", "copy url". Tab commands act on the tab the palette
// was opened over. They're carried out in background/actions.js.

import { isTypoOf } from './fuzzy.js';

// `name` and `detail` may depend on the current tab (pin ↔ unpin).
const COMMANDS = [
  {
    id: 'palette-settings',
    name: 'Dia Command Palette settings',
    aliases: ['settings', 'preferences', 'options', 'palette settings', 'command palette settings'],
    icon: 'sliders',
    hint: 'Open',
  },
  { id: 'new-tab', name: 'New tab', icon: 'plus', hint: 'Open' },
  { id: 'new-window', name: 'New window', icon: 'browser', hint: 'Open' },
  {
    id: 'reopen-tab',
    name: 'Reopen closed tab',
    aliases: ['undo close tab', 'restore closed tab', 'closed tab'],
    icon: 'undo',
  },
  { id: 'duplicate-tab', name: 'Duplicate tab', aliases: ['clone tab'], icon: 'copy', tab: true },
  {
    id: 'copy-url',
    name: 'Copy URL',
    aliases: ['copy link', 'copy address', 'copy page url', 'url copy'],
    icon: 'copy',
    hint: 'Copy',
    tab: true,
    detail: (tab) => tab.url,
  },
  {
    id: 'pin-tab',
    name: (tab) => (tab.pinned ? 'Unpin tab' : 'Pin tab'),
    aliases: ['pin tab', 'unpin tab'],
    icon: 'pin',
    tab: true,
  },
  {
    id: 'mute-tab',
    name: (tab) => (tab.mutedInfo?.muted ? 'Unmute tab' : 'Mute tab'),
    aliases: ['mute tab', 'unmute tab', 'silence tab'],
    icon: 'volume',
    tab: true,
  },
  { id: 'close-tab', name: 'Close tab', icon: 'close', tab: true },
  {
    id: 'close-other-tabs',
    name: 'Close other tabs',
    icon: 'close',
    tab: true,
    confirm: true, // asks before running; see main.js
    detail: () => 'Unpinned tabs in this window',
  },
];

const MIN_QUERY_LENGTH = 3;
const MAX_COMMANDS = 3;

/**
 * Commands matching the query, best first: a name or alias that starts with
 * it, then a word inside one, then (if nothing else) a misspelling.
 * @param current the tab the palette is over, or null if it isn't known
 */
export function matchCommands(query, current) {
  const lower = query.trim().toLowerCase();
  if (lower.length < MIN_QUERY_LENGTH) return [];

  const usable = usableCommands(current);
  const ranked = usable
    .map((command) => ({ command, rank: rank(labels(command, current), lower) }))
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank);
  const matches = ranked.length
    ? ranked
    : usable
        .filter((command) => labels(command, current).some((label) => isTypoOf(lower, label)))
        .map((command) => ({ command, rank: 1 }));

  return matches.slice(0, MAX_COMMANDS).map(({ command, rank }) => row(command, current, rank === EXACT));
}

/** The row for one command by id, for a learned pick. */
export function commandById(id, current) {
  const command = usableCommands(current).find((entry) => entry.id === id);
  return command ? row(command, current) : null;
}

export function commandNames(current) {
  return usableCommands(current).map((command) => resolve(command.name, current).toLowerCase());
}

// Tab commands need a tab to act on.
function usableCommands(current) {
  return COMMANDS.filter((command) => !command.tab || current);
}

const EXACT = 3;
function rank(names, lower) {
  if (names.includes(lower)) return EXACT;
  if (names.some((name) => name.startsWith(lower))) return 2;
  return names.some((name) => name.split(' ').some((word) => word.startsWith(lower))) ? 1 : 0;
}

function labels(command, current) {
  return [resolve(command.name, current).toLowerCase(), ...(command.aliases ?? [])];
}

function row(command, current, exact = false) {
  return {
    kind: 'command',
    command: command.id,
    title: resolve(command.name, current),
    detail: command.detail ? resolve(command.detail, current) : undefined,
    icon: command.icon,
    hint: command.hint ?? 'Run',
    confirm: command.confirm,
    exact,
  };
}

function resolve(value, current) {
  return typeof value === 'function' ? value(current ?? {}) : value;
}
