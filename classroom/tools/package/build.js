// `npm run package` — builds dist/SaturdayEnglish-Windows.zip (a Node single executable).
// `npm run package -- --target linux` builds the same thing for Linux, for testing.
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { inject } from 'postject';
import { untar } from '../../server/tunnel.js';
import { ContentStore } from '../../server/content.js';
import { zipFolder } from './zip.js';
import { describe, removeSignature } from './pe.js';
import { thirdPartyLicenses } from './licenses.js';

const ROOT = path.join(import.meta.dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');
const NODE_VERSION = '22.24.0';
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const target = process.argv.includes('--target') ? process.argv[process.argv.indexOf('--target') + 1] : 'win';
if (!['win', 'linux'].includes(target)) throw new Error('--target must be win or linux');

function run(args, options = {}) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`Failed: node ${args.join(' ')}`);
}

/** The official Node binary for the target, from the npm registry. */
function nodeBinary(cache) {
  const name = target === 'win' ? 'node-win-x64' : 'node-linux-x64';
  const tgz = path.join(cache, `${name}-${NODE_VERSION}.tgz`);
  if (!existsSync(tgz)) {
    console.log(`Downloading ${name}@${NODE_VERSION}…`);
    const npm = process.env.npm_execpath;
    if (!npm) throw new Error('Run this with "npm run package".');
    run([npm, 'pack', `${name}@${NODE_VERSION}`, '--pack-destination', cache], { cwd: cache });
  }
  const archive = readFileSync(tgz);
  const binary = untar(archive, target === 'win' ? 'node.exe' : 'node');
  if (!binary || binary.length < 1_000_000) throw new Error(`No Node binary inside ${tgz}`);
  const license = untar(archive, 'LICENSE')?.toString('utf8');
  return { binary: Buffer.from(binary), license };
}

async function bundle(work) {
  const outfile = path.join(work, 'server.cjs');
  await build({
    stdin: { contents: "import { main } from './server/index.js';\nmain();\n", resolveDir: ROOT },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile,
    external: ['bufferutil', 'utf-8-validate'], // optional speed-ups for ws; it works without them
    // There is no import.meta in CommonJS; the packaged app locates files from the executable.
    define: { 'import.meta.url': 'seaUrl', 'import.meta.dirname': 'seaDir' },
    banner: { js: 'const seaDir = require("node:path").dirname(process.execPath);\nconst seaUrl = "file:///packaged/server.cjs";' },
    logLevel: 'warning',
  });
  const blob = path.join(work, 'sea.blob');
  const config = path.join(work, 'sea.json');
  writeFileSync(config, JSON.stringify({ main: outfile, output: blob, disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false }));
  run(['--experimental-sea-config', config]);
  return readFileSync(blob);
}

/** Dialogue and listening texts that still have no recording. */
function missingRecordings() {
  const store = new ContentStore(path.join(ROOT, 'content'));
  const index = store.index();
  const refs = [...index.courses.flatMap((c) => c.levels.flatMap((l) => l.units.map((u) => u.ref))), ...index.exams.map((e) => e.ref)];
  return refs.flatMap((ref) => {
    const content = store.get(ref);
    const parts = content.type === 'exam' ? content.parts.filter((p) => p.script) : content.sections.filter((s) => ['dialogue', 'listening'].includes(s.type));
    return parts.filter((p) => !p.audio).map((p) => `${content.id}/${p.id}`);
  });
}

async function main() {
  if (process.versions.node !== NODE_VERSION) {
    throw new Error(`Package with Node ${NODE_VERSION} (this is ${process.versions.node}): the app blob must match the executable.`);
  }
  run([path.join(ROOT, 'server', 'vendor.js')]);
  const cache = path.join(DIST, '.cache');
  const work = path.join(DIST, '.work', target);
  const folder = path.join(DIST, target, 'Saturday English');
  for (const dir of [work, folder]) rmSync(dir, { recursive: true, force: true });
  for (const dir of [cache, work, folder]) mkdirSync(dir, { recursive: true });

  const blob = await bundle(work);
  const node = nodeBinary(cache);
  const exe = path.join(folder, target === 'win' ? 'Saturday English.exe' : 'Saturday English');
  writeFileSync(exe, target === 'win' ? removeSignature(node.binary) : node.binary);
  chmodSync(exe, 0o755);
  await inject(exe, 'NODE_SEA_BLOB', blob, { sentinelFuse: FUSE });

  cpSync(path.join(ROOT, 'public'), path.join(folder, 'public'), { recursive: true });
  cpSync(path.join(ROOT, 'content'), path.join(folder, 'content'), {
    recursive: true,
    filter: (source) => !/[\\/]_sample($|[\\/])|\.part(\.mp3)?$|__pycache__/.test(source),
  });
  cpSync(path.join(import.meta.dirname, 'README (Español).txt'), path.join(folder, 'README (Español).txt'));
  // Notepad reads this reliably with a byte-order mark and Windows line endings.
  const readme = path.join(folder, 'README (Español).txt');
  writeFileSync(readme, `\uFEFF${readFileSync(readme, 'utf8').replace(/\r?\n/g, '\r\n')}`);
  writeFileSync(path.join(folder, 'THIRD_PARTY_LICENSES.txt'), thirdPartyLicenses(ROOT, node.license));

  if (target === 'win') {
    const info = describe(readFileSync(exe));
    console.log(`Windows executable: x64=${info.x64}, signed=${info.signed}, sections: ${info.sections.join(' ')}`);
  }
  const zip = path.join(DIST, `SaturdayEnglish-${target === 'win' ? 'Windows' : 'Linux'}.zip`);
  const { files, bytes } = zipFolder(folder, zip);
  console.log(`\n${zip}\n${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
  const missing = missingRecordings();
  if (missing.length) {
    console.log(`\nWARNING: ${missing.length} recordings are missing (run tools/tts/make_audio.py, then package again):\n  ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', …' : ''}`);
  }
}

await main();
