// Collects the licences of everything shipped inside the package.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export function thirdPartyLicenses(root, nodeLicense) {
  const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const parts = [
    'Saturday English · Live Classroom — third-party software',
    '',
    'Recordings: synthesised with the Kokoro-82M text-to-speech model (Apache License 2.0),',
    'https://huggingface.co/hexgrad/Kokoro-82M',
    '',
  ];
  const add = (title, text) => parts.push('='.repeat(78), title, '='.repeat(78), '', String(text).trim(), '');
  add('Node.js', nodeLicense || 'MIT License. https://github.com/nodejs/node/blob/main/LICENSE');
  for (const [key, info] of Object.entries(lock.packages).sort(([a], [b]) => a.localeCompare(b))) {
    if (!key || info.dev) continue;
    const dir = path.join(root, key);
    if (!existsSync(dir)) continue;
    const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
    const name = key.split('node_modules/').pop();
    add(`${name} ${info.version} — ${info.license || 'see below'}`, file ? readFileSync(path.join(dir, file), 'utf8') : `License: ${info.license || 'unknown'}`);
  }
  return parts.join('\n');
}
