import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const port = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));

export function loadConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || path.join(ROOT, 'data'));
  return {
    httpPort: port(env.PORT, 3000),
    httpsPort: port(env.HTTPS_PORT, 3443),
    noOpen: env.NO_OPEN === '1',
    dataDir,
    contentDir: path.resolve(env.CONTENT_DIR || path.join(ROOT, 'content')),
    publicDir: path.join(ROOT, 'public'),
    mediaDir: path.join(ROOT, 'media'),
  };
}
