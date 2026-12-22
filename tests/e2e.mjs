// End-to-end check in a real browser: loads the unpacked extension into a
// throwaway Chrome profile and drives it over the DevTools protocol. No
// dependencies. `npm run e2e`
//
// Covers what the unit tests and the preview can't: the service worker, the
// overlay injected into a real page, and actions that touch real tabs.
// Set CHROME to the browser binary if it isn't in the usual place.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('../extension', import.meta.url));
const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((path) => path && existsSync(path));
if (!CHROME) {
  console.error('No Chrome found. Set CHROME=/path/to/chrome.');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, timeout = 8000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await sleep(100);
  }
}

// ---------- a site to open the palette over ----------

const site = createServer((request, response) => {
  const name = request.url.slice(1) || 'home';
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end(`<!doctype html><title>Fixture ${name}</title><h1>${name}</h1>`);
});
await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${site.address().port}`;

// ---------- the browser ----------

const profile = mkdtempSync(join(tmpdir(), 'browser-palette-e2e-'));
const chrome = spawn(
  CHROME,
  [
    `--user-data-dir=${profile}`,
    // Chrome no longer honours --load-extension; over the debugging pipe it
    // will load an unpacked extension when asked (Extensions.loadUnpacked).
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    `${origin}/alpha`,
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
);

let failed = false;
try {
  // The pipe carries JSON messages separated by a null byte: commands go in
  // on fd 3, replies come out on fd 4. Each target gets a session on it.
  const [toBrowser, fromBrowser] = [chrome.stdio[3], chrome.stdio[4]];
  let nextId = 0;
  const pending = new Map();
  let buffered = '';
  fromBrowser.setEncoding('utf8');
  fromBrowser.on('data', (chunk) => {
    buffered += chunk;
    for (let end; (end = buffered.indexOf('\0')) >= 0; buffered = buffered.slice(end + 1)) {
      const message = JSON.parse(buffered.slice(0, end));
      const waiter = pending.get(message.id);
      if (!waiter) continue;
      pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      toBrowser.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });

  const targets = async () => (await send('Target.getTargets')).targetInfos;
  const attach = async (targetId) => (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  /** Evaluates an expression in a target and returns its (awaited) value. */
  const run = async (sessionId, expression) => {
    const { result, exceptionDetails } = await send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };

  const find = (matches, what) => until(async () => (await targets()).find(matches), what);
  const pages = async () => (await targets()).filter((target) => target.type === 'page');
  const step = (name) => console.log(`✔ ${name}`);

  // ---------- the extension loaded ----------

  await send('Extensions.loadUnpacked', { path: EXTENSION });
  const worker = await find(
    (target) => target.type === 'service_worker' && target.url.endsWith('/background/service-worker.js'),
    'the extension service worker'
  );
  const extensionOrigin = worker.url.replace('/background/service-worker.js', ''); // chrome-extension://<id>
  const background = await attach(worker.targetId);
  await until(() => run(background, `typeof chrome !== 'undefined' && Boolean(chrome.tabs)`), 'the service worker to be ready');
  step('extension loaded, service worker running');

  // A second tab, so there is something to switch to.
  await send('Target.createTarget', { url: `${origin}/beta` });
  const alpha = await find((target) => target.type === 'page' && target.url === `${origin}/alpha`, 'the first tab');
  const beta = await find((target) => target.type === 'page' && target.url === `${origin}/beta`, 'the second tab');
  await send('Target.activateTarget', { targetId: alpha.targetId });
  const alphaPage = await attach(alpha.targetId);
  await until(() => run(alphaPage, `document.readyState === 'complete'`), 'the page to load');

  // The keyboard shortcut can't be pressed from here; firing the command
  // event is the same thing the shortcut does.
  const toggle = () => run(background, `chrome.commands.onCommand.dispatch('toggle-palette')`);
  const hostExists = () => run(alphaPage, `Boolean(document.getElementById('dia-command-palette-host'))`);
  const paletteTargets = async () => (await targets()).filter((target) => target.url.startsWith(`${extensionOrigin}/palette/`));

  /** Opens the palette over the first tab and returns a session inside it. */
  async function openPalette() {
    await send('Target.activateTarget', { targetId: alpha.targetId });
    await until(
      () => run(background, `chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => tab?.url)`).then((url) => url === `${origin}/alpha`),
      'the first tab to be active'
    );
    await toggle();
    await until(hostExists, 'the overlay to be injected');
    const frame = await until(async () => (await paletteTargets())[0], 'the palette frame');
    const session = await attach(frame.targetId);
    await until(() => run(session, `document.querySelectorAll('.row').length > 0`), 'the palette to list results');
    return { session, frame };
  }

  const rows = (session) =>
    run(session, `[...document.querySelectorAll('.row')].map((row) => row.querySelector('.row__title').textContent)`);
  const type = (session, text) =>
    run(
      session,
      `(() => { const input = document.getElementById('query'); input.value = ${JSON.stringify(text)};
        input.dispatchEvent(new Event('input', { bubbles: true })); })()`
    );
  const press = (session, key, modifiers = {}) =>
    run(session, `document.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true, ...${JSON.stringify(modifiers)} }))`);

  // ---------- overlay ----------

  let palette = await openPalette();
  assert.equal(palette.frame.type, 'iframe', 'the palette should be an in-page frame, not a window');
  assert.match(palette.frame.url, /[?&]mode=frame/);
  assert.match(palette.frame.url, /[?&]theme=(light|dark)(&|$)/);
  assert.equal((await pages()).filter((page) => page.url.startsWith(extensionOrigin)).length, 0, 'no fallback window');
  step('⌘T command injects the overlay into the page (no popup window)');

  assert.deepEqual(await rows(palette.session), ['Fixture beta', 'New tab']);
  step('empty palette lists the other open tab, then New tab');

  // ---------- content security policy ----------

  await until(() => run(palette.session, `document.querySelector('.row__icon img')?.naturalWidth > 0`), 'a favicon to load');
  const violated = await run(
    palette.session,
    `new Promise((resolve) => {
      document.addEventListener('securitypolicyviolation', (event) => resolve(event.violatedDirective), { once: true });
      fetch('https://example.com/').catch(() => {});
      setTimeout(() => resolve(null), 2000);
    })`
  );
  assert.equal(violated, 'connect-src', 'a request to a host off the list should be refused');
  step('favicons load, and the palette cannot reach a host its policy does not list');

  await press(palette.session, 'Escape');
  await until(async () => !(await hostExists()), 'the overlay to close');
  step('Escape closes the overlay');

  // ---------- switching tabs ----------

  palette = await openPalette();
  await press(palette.session, 'Enter');
  await until(
    () => run(background, `chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => tab?.url)`).then((url) => url === `${origin}/beta`),
    'the second tab to become active'
  );
  assert.equal(await hostExists(), false);
  step('Enter switches to the previous tab and closes the overlay');

  // ---------- answers, commands, settings ----------

  palette = await openPalette();
  await type(palette.session, '2 * (3 + 4)');
  assert.equal((await rows(palette.session))[0], '2 * (3 + 4) = 14');
  await type(palette.session, 'settings');
  assert.deepEqual((await rows(palette.session)).slice(0, 2), ['Settings', 'Dia Command Palette settings']);
  step('answers and the two settings rows appear in the real palette');

  // ---------- opening an address, and learning from it ----------

  const openAddress = async (typed) => {
    await type(palette.session, typed);
    await press(palette.session, 'Enter');
    await until(async () => !(await hostExists()), 'the overlay to close');
  };
  await openAddress(`127.0.0.1:${site.address().port}/gamma`);
  await find((target) => target.type === 'page' && target.url === `${origin}/gamma`, 'the typed address to open in a new tab');
  step('typing an address and pressing Enter opens it in a new tab');

  const picks = await until(
    () => run(background, `chrome.storage.local.get('picks').then((stored) => stored.picks)`),
    'the pick to be remembered'
  );
  assert.equal(picks[0].key, `page:127.0.0.1:${site.address().port}/gamma`);
  step('the service worker remembers what was picked');

  // ---------- a tab command ----------

  palette = await openPalette();
  const before = (await pages()).length;
  await type(palette.session, 'duplicate tab');
  assert.equal((await rows(palette.session))[0], 'Duplicate tab');
  await press(palette.session, 'Enter');
  await until(async () => (await pages()).filter((page) => page.url === `${origin}/alpha`).length === 2, 'the tab to be duplicated');
  assert.equal((await pages()).length, before + 1);
  step('"duplicate tab" duplicates the tab the palette was over');

  // ---------- history cache ----------

  const cached = await until(
    () => run(background, `chrome.storage.session.get('historyCorpus').then((stored) => stored.historyCorpus?.pages?.length)`),
    'the history corpus to be cached'
  );
  assert.ok(cached >= 1);
  step(`history corpus is cached for the session (${cached} pages)`);

  // ---------- theme ----------

  await run(background, `chrome.storage.local.set({ theme: 'dark' })`);
  await send('Target.activateTarget', { targetId: alpha.targetId });
  palette = await openPalette();
  assert.match(palette.frame.url, /[?&]theme=dark/);
  assert.equal(await run(palette.session, `getComputedStyle(document.querySelector('.panel')).backgroundColor`), 'rgb(13, 15, 16)');
  assert.equal(await run(palette.session, `getComputedStyle(document.documentElement).colorScheme`), 'dark');
  step('the dark theme setting reaches the overlay');

  // ---------- closing a tab from the list ----------

  const listed = (await pages()).length;
  await type(palette.session, 'fixture');
  await press(palette.session, 'Backspace', { shiftKey: true });
  await sleep(400);
  assert.equal((await pages()).length, listed, '⇧⌫ while typing closes nothing');
  await press(palette.session, 'ArrowDown');
  await press(palette.session, 'Backspace', { shiftKey: true });
  await until(async () => (await pages()).length === listed - 1, 'the selected tab to close');
  step('⇧⌫ closes the selected tab, but only once the selection has been moved');

  // ---------- a command that asks first ----------

  await type(palette.session, 'close other tabs');
  const open = (await pages()).length;
  await press(palette.session, 'Enter');
  await until(async () => /^Close \d+ other tabs\?$/.test((await rows(palette.session))[0]), 'the confirmation question');
  assert.equal((await pages()).length, open, 'nothing closes on the first Enter');
  await type(palette.session, 'close other tabs'); // typing withdraws the question
  assert.equal((await rows(palette.session))[0], 'Close other tabs');
  await press(palette.session, 'Enter');
  await until(async () => /\?$/.test((await rows(palette.session))[0]), 'the confirmation question again');
  await press(palette.session, 'Enter');
  await until(async () => (await pages()).length === 1, 'the other tabs to close');
  assert.equal((await pages())[0].targetId, alpha.targetId);
  step('"close other tabs" asks first, then closes everything but this tab');

  console.log('\nAll end-to-end checks passed.');
} catch (error) {
  failed = true;
  console.error(`\n✖ ${error.message}`);
} finally {
  chrome.kill();
  site.close();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
