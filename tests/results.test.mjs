import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labels, searched, tab, visit } from './helpers.mjs';

const { buildCorpus } = await import('../extension/palette/corpus.js');
const { buildResults } = await import('../extension/palette/results.js');
const { complete } = await import('../extension/palette/complete.js');
const { topSite } = await import('../extension/palette/tophit.js');

const corpus = buildCorpus([
  visit('Claude', 'https://claude.ai/new', 40, 0, 5),
  visit('GitHub', 'https://github.com/', 140, 0, 30),
  visit('acme/widgets', 'https://github.com/acme/widgets', 60, 1),
  visit('Acme', 'https://acme.dev/', 30, 0, 10),
  visit('Inbox - Gmail', 'https://mail.google.com/mail/u/0/#inbox', 80, 0),
  visit('Google Calendar', 'https://calendar.google.com/calendar/u/0/r/week', 20, 0),
  visit('Built-in React Hooks – React', 'https://react.dev/reference/react/hooks', 14, 1),
  visit('Reach out to us', 'https://example.com/contact', 1, 2),
  visit('One-off page', 'https://onceonly.example/', 1, 60),
  searched('react server components'),
  searched('weather toronto', 0),
]);

const tabs = [
  tab(2, 'Pull requests · acme/widgets', 'https://github.com/acme/widgets/pulls'),
  tab(3, 'Fwd: acme.dev invoice - Gmail', 'https://mail.google.com/mail/u/0/#inbox/abc'),
  tab(4, 'Hacker News', 'https://news.ycombinator.com/'),
  tab(5, 'Fleet', 'https://fleet.acme.dev/dashboard'),
];
const current = tab(1, 'Current page', 'https://example.com/article');

const results = (query, extra = {}) => buildResults({ query, tabs, corpus, current, ...extra });
const first = (query, extra) => labels(results(query, extra))[0];

test('corpus extracts past searches and weights pages', () => {
  assert.deepEqual(corpus.searches.map((search) => search.term).sort(), ['react server components', 'weather toronto']);
  const weight = (host) => corpus.pages.find((page) => page.pretty.startsWith(host)).weight;
  assert.ok(weight('github.com') > weight('onceonly.example'));
});

test('empty query lists tabs, most recent first, then New tab', () => {
  assert.deepEqual(labels(results('')), [...tabs.map((entry) => `tab:${entry.title}`), 'newtab:New tab']);
});

test('a word history knows opens that site, not a search', () => {
  assert.equal(first('claude'), 'url:claude.ai');
  // The address has no "gmail" in it; the title does.
  assert.equal(first('gmail', { tabs: [] }), 'url:Inbox - Gmail');
  assert.equal(first('gmail'), 'tab:Fwd: acme.dev invoice - Gmail'); // Gmail is already open
  assert.equal(topSite('claude', corpus.pages).host, 'claude.ai');
  assert.equal(topSite('onceonly', corpus.pages), null); // one stray visit isn't a habit
});

test('an unknown word searches the web first', () => {
  assert.equal(first('zebra facts'), 'search:zebra facts');
});

test('a file name is a search first, with the address under it', () => {
  assert.deepEqual(labels(results('node.js')).slice(0, 2), ['search:node.js', 'url:node.js']);
  assert.equal(first('readme.md'), 'search:readme.md');
  // Still addresses: a path, a subdomain, or a site history knows.
  assert.equal(first('readme.md/docs'), 'url:readme.md/docs');
  assert.equal(first('docs.example.sh'), 'url:docs.example.sh');
  const visited = buildCorpus([visit('Node.js', 'https://node.js/', 9, 0, 3)]);
  assert.equal(first('node.js', { corpus: visited }), 'url:node.js');
});

test('a typed address is first, above tabs that merely mention it', () => {
  assert.deepEqual(labels(results('acme.dev')).slice(0, 3), ['url:acme.dev', 'tab:Fwd: acme.dev invoice - Gmail', 'tab:Fleet']);
  assert.equal(first('example.org'), 'url:example.org');
  assert.equal(first('acme.de'), 'url:acme.dev'); // on the way to a known site
});

test('an open tab on the destination wins over opening it again', () => {
  const open = [...tabs, tab(9, 'Claude', 'https://claude.ai/chat/1')];
  assert.equal(first('claude', { tabs: open }), 'tab:Claude');
  assert.equal(first('hacker'), 'tab:Hacker News');
});

test('misspelled queries still find tabs and sites', () => {
  assert.equal(first('hacekr news'), 'tab:Hacker News');
  assert.equal(first('cluade'), 'url:claude.ai');
  assert.equal(first('calender'), 'url:calendar.google.com');
});

test('near misses only appear when nothing matches as typed', () => {
  const history = results('react').filter((result) => result.section === 'History');
  assert.ok(!history.some((result) => result.title === 'Reach out to us'));
});

test('answers come first', () => {
  assert.equal(first('1 + 1'), 'answer:1 + 1 = 2');
  assert.equal(results('1 + 1')[0].value, '2');
  assert.equal(results('30 f to c')[0].kind, 'answer');
});

test('currency points at the setting until it is on', () => {
  assert.ok(labels(results('100 usd to eur')).includes('options:Turn on currency conversion'));
  const on = results('100 usd to eur', {
    settings: { currencyConversion: true },
    rates: { values: { USD: 1, EUR: 0.934 }, updated: Date.now() },
  });
  assert.equal(labels(on)[0], 'answer:100 USD = 93.40 EUR');
});

test('"settings" is the browser\'s settings, then the palette\'s', () => {
  const rows = results('settings');
  assert.deepEqual(labels(rows).slice(0, 2), ['url:Settings', 'command:palette-settings']);
  assert.equal(rows[0].url, 'chrome://settings');
  // …even when a tab or a site would otherwise lead.
  const busy = [...tabs, tab(8, 'Settings – Linear', 'https://linear.app/settings')];
  assert.deepEqual(labels(results('settings', { tabs: busy })).slice(0, 2), ['url:Settings', 'command:palette-settings']);
});

test('browser pages and commands match by name', () => {
  assert.equal(first('extensions'), 'url:Extensions');
  assert.ok(labels(results('sett')).includes('command:palette-settings'));
  assert.equal(first('duplicate tab'), 'command:duplicate-tab');
  assert.ok(labels(results('reopen')).includes('command:reopen-tab'));
  assert.ok(labels(results('copy url')).includes('command:copy-url'));
});

test('commands follow the current tab, and need one', () => {
  const pinned = results('pin tab', { current: { ...current, pinned: true } });
  assert.equal(pinned[0].title, 'Unpin tab');
  assert.ok(!labels(results('duplicate tab', { current: null })).includes('command:duplicate-tab'));
});

test('bookmarks and recently closed tabs are searched', () => {
  const rows = results('stripe', {
    bookmarks: [{ title: 'Stripe Dashboard', url: 'https://dashboard.stripe.com/payments' }],
    closed: [{ title: 'Stripe Docs – Webhooks', url: 'https://docs.stripe.com/webhooks', sessionId: 's2' }],
  });
  const bookmark = rows.find((row) => row.section === 'Bookmarks');
  const closed = rows.find((row) => row.section === 'Recently closed');
  assert.equal(bookmark.url, 'https://dashboard.stripe.com/payments');
  assert.deepEqual([closed.kind, closed.sessionId, closed.hint], ['restore', 's2', 'Reopen']);
});

test('a page already open or already listed is not repeated', () => {
  const rows = results('hacker', { bookmarks: [{ title: 'Hacker News', url: 'https://news.ycombinator.com/' }] });
  assert.equal(rows.filter((row) => row.title === 'Hacker News').length, 1);
});

test('inline completion: address, name, past search, title', () => {
  const state = { tabs, corpus, current };
  assert.deepEqual(complete('gi', state), { rest: 'thub.com', value: 'github.com', kind: 'address' });
  assert.equal(complete('github.com/', state).value, 'github.com/acme/widgets');
  assert.deepEqual(complete('react s', state), { rest: 'erver components', value: 'react server components', kind: 'search' });
  assert.equal(complete('ext', state).value, 'extensions');
  assert.equal(complete('dupl', state).value, 'duplicate tab');
  assert.equal(complete('hacker', state).kind, 'title');
  assert.equal(complete('onceonly', state), null); // not enough evidence
  assert.equal(complete('zebra', state), null);
});
