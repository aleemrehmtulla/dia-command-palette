// Optional web suggestions. Only called when the user has turned them on.
//
// Both providers answer with `[query, [suggestion, ...], ...]`. Neither
// endpoint is a documented API, so every failure path (offline, blocked,
// slow, changed format) resolves to an empty list and the palette carries on
// with local results.

const PROVIDERS = {
  google: {
    label: 'Google',
    url: (query) => `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`,
  },
  duckduckgo: {
    label: 'DuckDuckGo',
    url: (query) => `https://duckduckgo.com/ac/?type=list&q=${encodeURIComponent(query)}`,
  },
};

const TIMEOUT_MS = 2000;
const MAX_SUGGESTIONS = 6;
const MAX_LENGTH = 80;

export const PROVIDER_LABELS = Object.fromEntries(
  Object.entries(PROVIDERS).map(([id, provider]) => [id, provider.label])
);

/**
 * @param {AbortSignal} signal aborted when a newer keystroke supersedes this one
 * @returns {Promise<string[]>} never rejects
 */
export async function fetchSuggestions(query, providerId, signal) {
  const provider = PROVIDERS[providerId] ?? PROVIDERS.google;
  try {
    const response = await fetch(provider.url(query), {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      credentials: 'omit', // no cookies: requests aren't tied to an account
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    if (!response.ok) return [];
    return parse(await response.json());
  } catch {
    return [];
  }
}

function parse(payload) {
  const list = Array.isArray(payload) ? payload[1] : null;
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item && item.length <= MAX_LENGTH)
    .slice(0, MAX_SUGGESTIONS);
}
