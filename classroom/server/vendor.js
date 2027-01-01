// Copies browser-side dependencies into public/vendor (runs on `npm install`).
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(root, 'public', 'vendor');
mkdirSync(dest, { recursive: true });
const candidates = ['node_modules/marked/lib/marked.esm.js', 'node_modules/marked/marked.esm.js'];
const src = candidates.map((c) => path.join(root, c)).find(existsSync);
if (src) copyFileSync(src, path.join(dest, 'marked.esm.js'));
else console.warn('marked not found; run npm install');
