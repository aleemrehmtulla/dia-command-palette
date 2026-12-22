// A stand-in for the `chrome.*` APIs the palette uses, with sample tabs and
// history. Messages the palette would send to the service worker are logged
// and kept on `window.__messages`.

(() => {
  const now = Date.now();
  const tab = (id, title, url, secondsAgo) => ({
    id,
    windowId: 1,
    title,
    url,
    lastAccessed: now - secondsAgo * 1000,
  });

  const tabs = [
    tab(1, 'Current page', 'https://example.com/', 0),
    tab(2, 'Pull requests · acme/widgets', 'https://github.com/acme/widgets/pulls', 5),
    tab(3, 'Inbox (12)', 'https://mail.google.com/mail/u/0/#inbox', 9),
    tab(4, 'Active issues', 'https://linear.app/acme/active', 20),
    tab(5, 'Built-in React Hooks – React', 'https://react.dev/reference/react/hooks', 30),
    tab(6, 'Command palette – Figma', 'https://www.figma.com/design/abc/command-palette', 40),
    tab(7, 'Hacker News', 'https://news.ycombinator.com/', 50),
    tab(8, 'chrome.commands | Chrome for Developers', 'https://developer.chrome.com/docs/extensions/reference/api/commands', 60),
    tab(9, 'Calendar – Week of December 21', 'https://calendar.google.com/calendar/u/0/r/week', 70),
    tab(10, 'A very long tab title that should truncate gracefully instead of wrapping onto a second line of the list', 'https://docs.example.org/some/really/long/path/that/keeps/going', 80),
    tab(11, 'MDN Web Docs', 'https://developer.mozilla.org/en-US/', 90),
  ];

  const visit = (title, url, visitCount, daysAgo, typedCount = 0) => ({
    title,
    url,
    visitCount,
    typedCount,
    lastVisitTime: now - daysAgo * 24 * 60 * 60 * 1000,
  });
  const searched = (term, daysAgo) =>
    visit(`${term} - Google Search`, `https://www.google.com/search?q=${encodeURIComponent(term)}`, 1, daysAgo);

  const history = [
    visit('GitHub', 'https://github.com/', 140, 0, 30),
    visit('acme/widgets', 'https://github.com/acme/widgets', 60, 1),
    visit('Issues · acme/widgets', 'https://github.com/acme/widgets/issues', 12, 2),
    visit('GitLab', 'https://gitlab.com/', 3, 40),
    visit('useEffect – React', 'https://react.dev/reference/react/useEffect', 9, 3),
    visit('Built-in React Hooks – React', 'https://react.dev/reference/react/hooks', 14, 1),
    visit('Reactive programming – Wikipedia', 'https://en.wikipedia.org/wiki/Reactive_programming', 1, 20),
    visit('Popover API – MDN', 'https://developer.mozilla.org/en-US/docs/Web/API/Popover_API', 4, 6),
    visit('Reddit', 'https://www.reddit.com/', 25, 2, 6),
    visit('Figma', 'https://www.figma.com/files', 30, 1, 4),
    searched('react server components', 1),
    searched('react useeffect cleanup', 5),
    searched('chrome extension command shortcut', 2),
    searched('weather toronto', 0),
  ];

  // A page that frames the palette (dev/poster.html) can bring its own sample:
  // { tabs: [[title, url]], history: [[title, url, visits, daysAgo, typed?]] }
  // and nothing else: no bookmarks, no closed tabs.
  // Or a function that is handed this frame and returns that.
  let sample = window.parent !== window ? window.parent.__sample : null;
  if (typeof sample === 'function') sample = sample(window.frameElement);
  if (sample?.tabs) {
    tabs.splice(1, tabs.length, ...sample.tabs.map(([title, url], index) => tab(index + 2, title, url, (index + 1) * 5)));
  }
  if (sample?.history) history.splice(0, history.length, ...sample.history.map((entry) => visit(...entry)));

  // Settings live in localStorage here, so the options page at
  // /options/index.html and the palette share them like the real thing.
  const STORAGE_KEY = 'mock:settings';
  // `?theme=dark` on any preview page stands in for the saved theme setting.
  const themeParam = new URLSearchParams(location.search).get('theme');
  const stored = () => ({
    ...(themeParam ? { theme: themeParam } : {}),
    ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'),
  });

  // Suggestion requests never reach the network in the preview. Set
  // localStorage['mock:suggest'] to "fail", "garbage", or "slow" to rehearse
  // the unhappy paths.
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, options = {}) => {
    const target = new URL(url, location.href);
    // Exchange rates: a fixed table, or a failure when localStorage['mock:rates']
    // is "fail".
    if (/open\.er-api\.com|frankfurter/.test(target.hostname)) {
      window.__rateRequests.push(target.href);
      if (localStorage.getItem('mock:rates') === 'fail') throw new TypeError('Failed to fetch');
      const rates = { USD: 1, EUR: 0.934, GBP: 0.782, JPY: 161.6, CAD: 1.441, AUD: 1.543, INR: 92.4, SGD: 1.301, CHF: 0.866, CNY: 6.7, MXN: 19.98, KRW: 1333 };
      return Response.json({ result: 'success', base_code: 'USD', time_last_update_unix: Math.floor(now / 1000), rates });
    }
    if (!/duckduckgo\.com|suggestqueries\.google\.com/.test(target.hostname)) return realFetch(url, options);

    window.__suggestRequests.push(target.href);
    const behaviour = localStorage.getItem('mock:suggest');
    if (behaviour === 'fail') throw new TypeError('Failed to fetch');
    if (behaviour === 'garbage') return new Response('<html>blocked</html>', { status: 200 });
    if (behaviour === 'slow') await new Promise((resolve) => setTimeout(resolve, 5000));
    options.signal?.throwIfAborted();

    const q = target.searchParams.get('q');
    const endings = ['keyboard', 'pencil', 'watch', 'engineering jobs', 'games'];
    return Response.json([q, endings.map((ending) => `${q.trimEnd()} ${ending}`)]);
  };

  window.__messages = [];
  window.__suggestRequests = [];
  window.__rateRequests = [];
  window.chrome = {
    runtime: {
      getURL: (path) => `${location.origin}/${path}`,
      sendMessage: (message) => {
        window.__messages.push(message);
        console.log('[to service worker]', message);
        // Stand in for the service worker's one lasting effect: learning.
        if (message.type === 'act' && message.learn && message.query) {
          import('/shared/learning.js').then(({ savePick }) => savePick(message.query, message.learn));
        }
      },
    },
    tabs: {
      query: async () => tabs,
      get: async (id) => tabs.find((entry) => entry.id === id) ?? tabs[0],
      remove: async (id) => console.log('[tabs.remove]', id),
    },
    history: {
      search: async ({ text }) =>
        history.filter((entry) => `${entry.title} ${entry.url}`.toLowerCase().includes(text.toLowerCase())),
    },
    bookmarks: {
      getTree: async () => sample ? [] : [
        {
          children: [
            { title: 'Linear roadmap', url: 'https://linear.app/acme/roadmap' },
            { title: 'Design tokens – Figma', url: 'https://www.figma.com/design/xyz/tokens' },
            { title: 'Stripe Dashboard', url: 'https://dashboard.stripe.com/payments' },
          ],
        },
      ],
    },
    sessions: {
      getRecentlyClosed: async () => sample ? [] : [
        { tab: { sessionId: 's1', title: 'Vercel – Deployments', url: 'https://vercel.com/acme/deployments' } },
        { tab: { sessionId: 's2', title: 'Stripe Docs – Webhooks', url: 'https://docs.stripe.com/webhooks' } },
      ],
    },
    storage: {
      local: {
        get: async (keys) =>
          typeof keys === 'string' ? { [keys]: stored()[keys] } : { ...keys, ...stored() },
        set: async (changes) => localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored(), ...changes })),
        remove: async (key) => {
          const { [key]: _removed, ...rest } = stored();
          localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
        },
      },
      // Session storage is per page load here, so every preview starts cold.
      // The one thing in it is the key the preview pages frame the palette with.
      session: { get: async (key) => (key === 'open:dev' ? { [key]: true } : {}), set: async () => {}, remove: async () => {} },
    },
  };
})();
