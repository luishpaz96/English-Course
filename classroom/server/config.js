import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** True inside the packaged app (a Node single executable). */
export const PACKAGED = Boolean(process.getBuiltinModule?.('node:sea')?.isSea());

// The packaged app finds its folders next to the executable, wherever it was unzipped.
export const ROOT = PACKAGED
  ? path.dirname(process.execPath)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const port = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));

function writable(dir) {
  try {
    mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.write-test');
    writeFileSync(probe, '');
    rmSync(probe);
    return true;
  } catch { return false; }
}

/** data/ next to the app, or a folder in the user's profile when that place is read-only. */
export function defaultDataDir(root = ROOT, env = process.env) {
  const local = path.join(root, 'data');
  if (!PACKAGED || writable(local)) return local;
  return env.APPDATA ? path.join(env.APPDATA, 'SaturdayEnglish') : path.join(os.homedir(), '.saturday-english');
}

export function loadConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || defaultDataDir(ROOT, env));
  return {
    httpPort: port(env.PORT, 3000),
    httpsPort: port(env.HTTPS_PORT, 3443),
    noOpen: env.NO_OPEN === '1',
    dataDir,
    binDir: PACKAGED ? path.join(dataDir, 'bin') : path.join(ROOT, 'bin'),
    contentDir: path.resolve(env.CONTENT_DIR || path.join(ROOT, 'content')),
    publicDir: path.join(ROOT, 'public'),
    mediaDir: path.join(ROOT, 'media'),
  };
}
