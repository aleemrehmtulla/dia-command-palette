// Syntax-checks every extension script and validates the manifest.
// `npm run check`

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../extension', import.meta.url));

function scripts(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return scripts(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

for (const file of scripts(root)) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const referenced = [
  manifest.background.service_worker,
  manifest.options_ui.page,
  ...Object.values(manifest.icons),
  ...manifest.web_accessible_resources.flatMap((entry) => entry.resources),
];
const missing = referenced.filter((path) => !existsSync(join(root, path)));
if (missing.length) {
  console.error(`manifest.json references missing files: ${missing.join(', ')}`);
  process.exit(1);
}

console.log(`ok: ${scripts(root).length} scripts, manifest v${manifest.version}`);
