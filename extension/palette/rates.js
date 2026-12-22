// Exchange rates for the opt-in currency converter. Only called when the
// user has turned currency conversion on.
//
// One table of rates is downloaded and kept for half a day, so converting
// never sends what was typed anywhere: the request is the same whatever the
// user is converting. If both sources fail, a stale table is better than
// none; with no table at all there is simply no currency answer.

import { HOUR } from '../shared/duration.js';

const SOURCES = [
  {
    url: 'https://open.er-api.com/v6/latest/USD',
    parse: (data) =>
      data?.result === 'success' && data.base_code === 'USD'
        ? { values: data.rates, updated: data.time_last_update_unix * 1000 }
        : null,
  },
  {
    url: 'https://api.frankfurter.dev/v1/latest?base=USD',
    parse: (data) =>
      data?.base === 'USD' && data.rates
        ? { values: { USD: 1, ...data.rates }, updated: Date.parse(data.date) }
        : null,
  },
];

const MAX_AGE_MS = 12 * HOUR;
const TIMEOUT_MS = 3000;
const CACHE_KEY = 'exchangeRates';

/**
 * @returns {Promise<{ values: Record<string, number>, updated: number } | null>}
 * rates per US dollar; never rejects
 */
export async function loadRates(now = Date.now()) {
  const cached = await readCache();
  if (cached && now - cached.fetched < MAX_AGE_MS) return cached;

  for (const source of SOURCES) {
    const table = await download(source);
    if (!table) continue;
    const fresh = { ...table, fetched: now };
    chrome.storage.local.set({ [CACHE_KEY]: fresh }).catch(() => {});
    return fresh;
  }
  return cached ?? null;
}

async function download(source) {
  try {
    const response = await fetch(source.url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) return null;
    const table = source.parse(await response.json());
    return isUsable(table) ? table : null;
  } catch {
    return null;
  }
}

function isUsable(table) {
  if (!table || typeof table.values !== 'object' || !Number.isFinite(table.updated)) return false;
  const rates = Object.values(table.values);
  return rates.length > 10 && rates.every((rate) => typeof rate === 'number' && rate > 0);
}

async function readCache() {
  try {
    const stored = (await chrome.storage.local.get({ [CACHE_KEY]: null }))[CACHE_KEY];
    return isUsable(stored) ? stored : null;
  } catch {
    return null;
  }
}
