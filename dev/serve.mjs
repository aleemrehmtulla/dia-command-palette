// Previews the palette in a normal browser tab, without loading the
// extension. Serves `extension/` and swaps the `chrome.*` APIs for the mock
// in `mock-chrome.js`. `npm run dev`

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 4173;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
};
const MOCK_TAG = '<script src="/dev/mock-chrome.js"></script>\n    ';

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let path;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (path === '/') path = '/dev/page.html';

  // The browser's favicon cache, stood in for by a public favicon service.
  if (path === '/_favicon/') {
    let host = '';
    try {
      host = new URL(url.searchParams.get('pageUrl')).hostname;
    } catch {}
    // dev/icons/<host>.png wins, for sites the service has no icon for.
    const local = /^[a-z0-9.-]+$/.test(host) ? await readFile(join(ROOT, 'dev/icons', `${host}.png`)).catch(() => null) : null;
    if (local) response.writeHead(200, { 'content-type': 'image/png' }).end(local);
    else response.writeHead(host ? 302 : 404, host ? { location: `https://www.google.com/s2/favicons?sz=64&domain=${host}` } : {}).end();
    return;
  }

  // /dev is served as it is; everything else is the extension.
  const fromRoot = path.startsWith('/dev/');
  const base = join(ROOT, fromRoot ? 'dev' : 'extension') + sep;
  const file = normalize(join(base, fromRoot ? path.slice('/dev'.length) : path));
  if (!file.startsWith(base)) {
    response.writeHead(403).end();
    return;
  }

  try {
    let body = await readFile(file);
    if (!fromRoot && path.endsWith('.html')) {
      body = body.toString().replace('<script type="module"', `${MOCK_TAG}<script type="module"`);
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`palette preview: http://localhost:${PORT}`);
});
