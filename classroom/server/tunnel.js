// Optional Cloudflare quick tunnel so students can join from anywhere (SPEC §2).
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, renameSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const RELEASES = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
const URL_PATTERN = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;

/** Release file for this computer. */
export function assetFor(platform = process.platform, arch = process.arch) {
  const cpu = { x64: 'amd64', arm64: 'arm64', arm: 'arm', ia32: '386' }[arch];
  if (!cpu) return null;
  // There is no Windows-on-ARM build; Windows runs the amd64 one.
  if (platform === 'win32') return `cloudflared-windows-${cpu === '386' ? '386' : 'amd64'}.exe`;
  if (platform === 'darwin') return ['amd64', 'arm64'].includes(cpu) ? `cloudflared-darwin-${cpu}.tgz` : null;
  if (platform === 'linux') return `cloudflared-linux-${cpu}`;
  return null;
}

/** Take one file out of a .tgz without needing a `tar` program. */
export function untar(tgz, wanted) {
  const tar = gunzipSync(tgz);
  for (let at = 0; at + 512 <= tar.length;) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    const size = parseInt(tar.toString('ascii', at + 124, at + 136).replace(/[\0 ]/g, '') || '0', 8);
    if (!name) break;
    if (path.posix.basename(name) === wanted) return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

const binaryName = (platform) => (platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');

export function findBinary(binDir, env = process.env, platform = process.platform) {
  const name = binaryName(platform);
  const dirs = [binDir, ...String(env.PATH || env.Path || '').split(path.delimiter)];
  return dirs.filter(Boolean).map((d) => path.join(d, name)).find((f) => {
    try { return statSync(f).isFile(); } catch { return false; }
  }) || null;
}

export async function download(binDir, { platform = process.platform, arch = process.arch, fetcher = fetch } = {}) {
  const asset = assetFor(platform, arch);
  if (!asset) throw new Error(`There is no cloudflared download for ${platform} ${arch}.`);
  const url = RELEASES + asset;
  const manual = `You can download ${url} yourself and save it as ${path.join(binDir, binaryName(platform))}.`;
  let data;
  try {
    const response = await fetcher(url, { redirect: 'follow', signal: AbortSignal.timeout(180_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = Buffer.from(await response.arrayBuffer());
  } catch (err) {
    throw new Error(`Could not download cloudflared (${err.cause?.code || err.message}). Check the internet connection. ${manual}`);
  }
  if (asset.endsWith('.tgz')) data = untar(data, 'cloudflared');
  if (!data || data.length < 1000) throw new Error(`The cloudflared download was not usable. ${manual}`);
  mkdirSync(binDir, { recursive: true });
  const target = path.join(binDir, binaryName(platform));
  writeFileSync(`${target}.part`, data);
  chmodSync(`${target}.part`, 0o755);
  if (existsSync(target)) rmSync(target);
  renameSync(`${target}.part`, target);
  return target;
}

export class Tunnel {
  /** onChange({ state: 'off'|'downloading'|'starting'|'online'|'error', url, message }) */
  constructor({ binDir, port, onChange, run = spawn, find = findBinary, get = download, timeout = 45_000 }) {
    Object.assign(this, { binDir, port, onChange: onChange || (() => {}), run, find, get, timeout });
    this.status = { state: 'off', url: '', message: '' };
    this.child = null;
    this.attempt = 0;
  }

  set(state, url = '', message = '') {
    this.status = { state, url, message };
    this.onChange(this.status);
  }

  async start() {
    if (['downloading', 'starting', 'online'].includes(this.status.state)) return;
    const attempt = ++this.attempt;
    try {
      let binary = this.find(this.binDir);
      if (!binary) {
        this.set('downloading', '', 'Downloading cloudflared (once only)…');
        binary = await this.get(this.binDir);
      }
      if (attempt !== this.attempt) return; // cancelled meanwhile
      this.set('starting', '', 'Creating your public link…');
      this.launch(binary);
    } catch (err) {
      if (attempt === this.attempt) this.set('error', '', err.message);
    }
  }

  launch(binary) {
    const child = this.run(binary, ['tunnel', '--url', `http://localhost:${this.port}`, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    this.child = child;
    let output = '';
    const fail = (message) => {
      if (this.child !== child) return;
      this.kill();
      this.set('error', '', message);
    };
    this.timer = setTimeout(() => fail('Cloudflare did not answer in time. Check the internet connection and try again.'), this.timeout);
    const read = (chunk) => {
      if (this.child !== child || this.status.state === 'online') return;
      output = (output + chunk).slice(-4000);
      const url = URL_PATTERN.exec(output)?.[0];
      if (!url) return;
      clearTimeout(this.timer);
      this.set('online', url);
    };
    child.stdout?.on('data', read);
    child.stderr?.on('data', read);
    child.on('error', (err) => fail(`cloudflared could not start: ${err.message}`));
    child.on('exit', () => fail('The online link stopped. Press “Online class” to start it again.'));
  }

  kill() {
    clearTimeout(this.timer);
    const child = this.child;
    this.child = null;
    child?.kill();
  }

  stop() {
    this.attempt += 1;
    this.kill();
    if (this.status.state !== 'off') this.set('off');
  }
}
