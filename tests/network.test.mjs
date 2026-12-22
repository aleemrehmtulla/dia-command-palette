// The two opt-in network features must never throw, whatever comes back.

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { storage } from './helpers.mjs';

const { fetchSuggestions } = await import('../extension/palette/suggest.js');
const { loadRates } = await import('../extension/palette/rates.js');

const realFetch = globalThis.fetch;
const requests = [];
const respond = (handler) => {
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    return handler(String(url));
  };
};
afterEach(() => {
  globalThis.fetch = realFetch;
  requests.length = 0;
  storage.clear();
});

const signal = () => new AbortController().signal;
const table = { result: 'success', base_code: 'USD', time_last_update_unix: 1797897751, rates: Object.fromEntries('USD EUR GBP JPY CAD AUD INR SGD CHF CNY MXN KRW'.split(' ').map((code, i) => [code, i + 1])) };

test('suggestions: parsed, sent without cookies', async () => {
  respond(() => Response.json(['best mech', ['best mechanical keyboard', 'best mechanic near me']]));
  assert.deepEqual(await fetchSuggestions('best mech', 'duckduckgo', signal()), ['best mechanical keyboard', 'best mechanic near me']);
  assert.match(requests[0].url, /^https:\/\/duckduckgo\.com\/ac\/\?/);
  assert.equal(requests[0].options.credentials, 'omit');
});

test('suggestions: every failure is an empty list', async () => {
  respond(() => { throw new TypeError('Failed to fetch'); });
  assert.deepEqual(await fetchSuggestions('x y', 'duckduckgo', signal()), []);
  respond(() => new Response('<html>blocked</html>'));
  assert.deepEqual(await fetchSuggestions('x y', 'google', signal()), []);
  respond(() => new Response('nope', { status: 500 }));
  assert.deepEqual(await fetchSuggestions('x y', 'google', signal()), []);
  respond(() => Response.json({ unexpected: true }));
  assert.deepEqual(await fetchSuggestions('x y', 'duckduckgo', signal()), []);
});

test('rates: downloaded once, then served from the cache', async () => {
  respond(() => Response.json(table));
  const first = await loadRates(1000);
  assert.equal(first.values.EUR, 2);
  assert.equal(requests.length, 1);
  assert.doesNotMatch(requests[0].url, /[?&]q=/); // nothing typed is sent
  await loadRates(2000);
  assert.equal(requests.length, 1);
});

test('rates: backup source, then a stale table, then nothing', async () => {
  respond((url) =>
    url.includes('er-api') ? new Response('down', { status: 503 }) : Response.json({ base: 'USD', date: '2026-12-21', rates: table.rates })
  );
  const backup = await loadRates(1000);
  assert.equal(backup.values.USD, 1);
  assert.equal(requests.length, 2);

  respond(() => { throw new TypeError('offline'); });
  const stale = await loadRates(1000 + 13 * 60 * 60 * 1000);
  assert.equal(stale.values.EUR, backup.values.EUR);

  storage.clear();
  assert.equal(await loadRates(1000), null);
});

test('rates: a malformed table is rejected', async () => {
  respond(() => Response.json({ result: 'success', base_code: 'USD', time_last_update_unix: 1, rates: { USD: 1, EUR: 'lots' } }));
  assert.equal(await loadRates(1000), null);
});
