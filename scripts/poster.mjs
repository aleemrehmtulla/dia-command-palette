// Renders dev/poster.html to docs/poster.png with headless Chrome.
// `npm run poster`. Set CHROME to the browser binary if it isn't in the
// usual place.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'docs/poster.png');
const PORT = 4178;
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
  (path) => path && existsSync(path)
);
if (!CHROME) throw new Error('No Chrome found. Set CHROME=/path/to/chrome.');

const profile = mkdtempSync(join(tmpdir(), 'palette-poster-'));
const server = spawn(process.execPath, [join(ROOT, 'dev/serve.mjs')], { env: { ...process.env, PORT }, stdio: 'ignore' });
try {
  await new Promise((resolve) => setTimeout(resolve, 800));
  spawnSync(
    CHROME,
    [
      '--headless=new',
      '--hide-scrollbars',
      `--user-data-dir=${profile}`,
      '--force-device-scale-factor=2',
      '--window-size=1400,788',
      '--virtual-time-budget=6000',
      `--screenshot=${OUT}`,
      `http://127.0.0.1:${PORT}/dev/poster.html`,
    ],
    { stdio: 'ignore' }
  );
  console.log(OUT);
} finally {
  server.kill();
  rmSync(profile, { recursive: true, force: true });
}
