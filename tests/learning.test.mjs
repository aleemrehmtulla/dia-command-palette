import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labels, storage, tab, visit } from './helpers.mjs';

const { describePick, learnedPick, loadPicks, recordPick, savePick, clearPicks } = await import('../extension/shared/learning.js');
const { buildCorpus } = await import('../extension/palette/corpus.js');
const { buildResults } = await import('../extension/palette/results.js');

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const clock = { kind: 'url', url: 'https://clockify.me/tracker', title: 'Clockify' };
const pick = describePick(clock);
const times = (count, query, chosen, at = now) =>
  Array.from({ length: count }).reduce((picks) => recordPick(picks, query, chosen, at), []);

test('describePick: pages, searches and commands are learned; answers are not', () => {
  assert.equal(pick.key, 'page:clockify.me/tracker');
  assert.equal(describePick({ kind: 'tab', pageUrl: 'https://www.Clockify.me/tracker/' }).key, pick.key);
  assert.equal(describePick({ kind: 'search', text: 'Weather' }).key, 'search:weather');
  assert.equal(describePick({ kind: 'command', command: 'pin-tab' }).key, 'command:pin-tab');
  assert.equal(describePick({ kind: 'answer', value: '2' }), null);
  assert.equal(describePick({ kind: 'restore', sessionId: 's1' }), null);
});

test('one pick is a coincidence, two is a habit', () => {
  assert.equal(learnedPick(times(1, 'cl', pick), 'cl', now), null);
  assert.equal(learnedPick(times(2, 'cl', pick), 'cl', now).url, clock.url);
  assert.equal(learnedPick(times(2, 'CL ', pick), 'cl', now).url, clock.url);
});

test('what was learned for longer text counts, at half strength, while typing', () => {
  assert.equal(learnedPick(times(2, 'cl', pick), 'c', now), null);
  assert.equal(learnedPick(times(4, 'cl', pick), 'c', now).url, clock.url);
  // …but never the other way: "clock" is not "cl".
  assert.equal(learnedPick(times(4, 'cl', pick), 'clo', now), null);
});

test('habits fade, and the stronger one wins', () => {
  assert.equal(learnedPick(times(2, 'cl', pick, now - 60 * DAY), 'cl', now), null);
  const other = describePick({ kind: 'url', url: 'https://claude.ai/', title: 'Claude' });
  let picks = times(2, 'cl', pick);
  for (let i = 0; i < 3; i++) picks = recordPick(picks, 'cl', other, now);
  assert.equal(learnedPick(picks, 'cl', now).url, 'https://claude.ai/');
});

test('the list is bounded and empty queries are ignored', () => {
  let picks = [];
  for (let i = 0; i < 500; i++) picks = recordPick(picks, `query ${i}`, pick, now + i);
  assert.equal(picks.length, 400);
  assert.equal(picks[0].q, 'query 499');
  assert.deepEqual(recordPick([], '  ', pick), []);
});

test('picks round-trip through storage', async () => {
  await savePick('cl', pick);
  await savePick('cl', pick);
  assert.equal(learnedPick(await loadPicks(), 'cl').url, clock.url);
  await clearPicks();
  assert.deepEqual(await loadPicks(), []);
  storage.clear();
});

const corpus = buildCorpus([
  visit('Claude', 'https://claude.ai/new', 40, 0, 5),
  visit('Clockify', 'https://clockify.me/tracker', 2, 5),
]);
const results = (query, extra = {}) => buildResults({ query, tabs: [], corpus, ...extra });

test('a learned pick becomes the first row, once, and is firm', () => {
  assert.equal(labels(results('cl'))[0], 'url:claude.ai');
  const rows = results('cl', { picks: times(2, 'cl', pick) });
  assert.equal(labels(rows)[0], 'url:Clockify');
  assert.ok(rows[0].firm);
  assert.equal(rows.filter((row) => row.url === clock.url).length, 1);
});

test('a learned page that is open switches to its tab', () => {
  const open = [tab(7, 'Tracker – Clockify', 'https://clockify.me/tracker')];
  const rows = results('cl', { picks: times(2, 'cl', pick), tabs: open });
  assert.deepEqual([rows[0].kind, rows[0].tabId], ['tab', 7]);
  assert.equal(rows.filter((row) => row.tabId === 7).length, 1);
});

test('a learned search or command is promoted too', () => {
  const search = describePick({ kind: 'search', text: 'claude pricing' });
  assert.equal(labels(results('claude', { picks: times(2, 'claude', search) }))[0], 'search:claude pricing');
  const command = describePick({ kind: 'command', command: 'reopen-tab' });
  assert.equal(labels(results('re', { picks: times(2, 're', command) }))[0], 'command:reopen-tab');
});

test('learning can be switched off, and answers still come first', () => {
  const picks = times(2, 'cl', pick);
  assert.equal(labels(results('cl', { picks, settings: { learnFromPicks: false } }))[0], 'url:claude.ai');
  const sum = results('1 + 1', { picks: times(2, '1 + 1', pick) });
  assert.deepEqual(labels(sum).slice(0, 2), ['answer:1 + 1 = 2', 'url:Clockify']);
});
