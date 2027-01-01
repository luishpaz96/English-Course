// Entry point: HTTP + HTTPS + WebSocket on /ws (SPEC §1–2).
import http from 'node:http';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { loadConfig, PACKAGED } from './config.js';
import { loadCertificate } from './certs.js';
import { loadHostKey } from './hostkey.js';
import { addressBook } from './net.js';
import { ContentStore } from './content.js';
import { Storage } from './storage.js';
import { Hub } from './ws.js';
import { Tunnel } from './tunnel.js';
import { cookies, mayFetchAudio } from './access.js';
import { saveImage } from './board.js';

const PORT_TRIES = 20;

const tryListen = (server, port) => new Promise((resolve, reject) => {
  const failed = (err) => { server.off('listening', ready); reject(err); };
  const ready = () => { server.off('error', failed); resolve(server.address().port); };
  server.once('error', failed);
  server.once('listening', ready);
  server.listen(port);
});

/** Use the wanted port, or the next free one. */
export async function listen(server, wanted) {
  for (let port = wanted; ; port++) {
    try {
      return await tryListen(server, port);
    } catch (err) {
      if (!['EADDRINUSE', 'EACCES'].includes(err.code) || !wanted || port >= wanted + PORT_TRIES) throw err;
    }
  }
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* the URL is printed anyway */ }
}

export async function startServer(config = loadConfig()) {
  const addresses = addressBook(config.dataDir, config.interfaces);
  const ips = addresses.ips();
  const hostKey = loadHostKey(config.dataDir);
  const content = new ContentStore(config.contentDir);
  const storage = new Storage(config.dataDir);
  const ports = {};
  const urlsFor = (code) => {
    const now = addresses.ips(); // the chosen address first
    return (now.length ? now : ['localhost']).map((ip) => `https://${ip}:${ports.https}/?code=${code}`);
  };
  const hub = new Hub({ content, storage, hostKey, urlsFor, addresses, log: config.log });

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'no-cache' });
    next();
  });
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/qr', async (req, res) => {
    const text = typeof req.query.text === 'string' ? req.query.text : '';
    if (!text || text.length > 500) return res.status(400).send('Missing or too long "text"');
    res.type('image/svg+xml').send(await QRCode.toString(text, { type: 'svg', margin: 1 }));
  });
  // With `root`, folders starting with a dot higher up in the path don't matter.
  app.get(['/host', '/host/'], (req, res) => res.sendFile('index.html', { root: path.join(config.publicDir, 'host') }));

  const guard = (req, res, next) => {
    const jar = cookies(req.headers.cookie);
    let file = '';
    try { file = decodeURIComponent(req.path).replace(/^\/+/, ''); } catch { return res.sendStatus(400); }
    const folder = file.split('/')[0];
    const allowed = mayFetchAudio({
      file,
      token: { host: jar.se_host || req.query.t, student: jar.se_class || req.query.t },
      room: hub.room,
      online: hub.tunnel.status.state !== 'off' && hub.tunnel.status.state !== 'error',
      isExam: /^[\w-]+$/.test(folder) && existsSync(path.join(config.contentDir, 'exams', `${folder}.json`)),
    });
    return allowed ? next() : res.status(403).send('Join the class to hear this recording.');
  };
  // Whiteboard pictures: uploaded by the teacher, seen only by members of the class.
  const imageDir = path.join(config.dataDir, 'board', 'images');
  const tokenOf = (req) => cookies(req.headers.cookie);
  const isHost = (req) => Boolean(hub.room) && tokenOf(req).se_host === hub.room.tokens.host;
  app.post('/api/board/image', (req, res, next) => (isHost(req) ? next() : res.sendStatus(403)),
    express.raw({ type: 'image/*', limit: '8mb' }), (req, res) => {
      const src = saveImage(imageDir, req.body);
      return src ? res.json({ src }) : res.status(400).send('Not a PNG, JPEG, GIF or WebP picture.');
    });
  app.use('/board-img', (req, res, next) => (isHost(req) || (hub.room && tokenOf(req).se_class === hub.room.tokens.student)
    ? next() : res.status(403).send('Join the class to see this picture.')), express.static(imageDir, { index: false }));
  app.use('/media', guard, express.static(config.mediaDir));
  app.use('/audio', guard, express.static(path.join(config.contentDir, 'audio'), { index: false }));
  app.use(express.static(config.publicDir));

  const httpServer = http.createServer(app);
  const httpsServer = https.createServer(await loadCertificate(config.dataDir, ips), app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  for (const server of [httpServer, httpsServer]) {
    server.on('upgrade', (req, socket, head) => {
      if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
      const remote = req.socket.remoteAddress || '';
      // Behind the local tunnel every student arrives from loopback; use the forwarded address then.
      const ip = /^(::1|::ffff:127\.|127\.)/.test(remote) ? req.headers['cf-connecting-ip'] || remote : remote;
      wss.handleUpgrade(req, socket, head, (ws) => hub.attach(ws, String(ip)));
    });
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) ws.terminate();
      else { ws.isAlive = false; ws.ping(); }
    }
  }, 15_000);

  ports.http = await listen(httpServer, config.httpPort);
  ports.https = await listen(httpsServer, config.httpsPort);

  hub.tunnel = new Tunnel({ binDir: config.binDir, port: ports.http, onChange: (status) => hub.tunnelChanged(status) });
  // Never leave the public link running after the classroom closes.
  process.once('exit', () => hub.tunnel.kill());

  const close = async () => {
    clearInterval(heartbeat);
    hub.tunnel.stop();
    storage.flush();
    storage.flushBoard();
    for (const ws of wss.clients) ws.terminate();
    await Promise.all([httpServer, httpsServer].map((s) => new Promise((r) => { s.closeAllConnections(); s.close(r); })));
  };
  const hostUrl = `http://localhost:${ports.http}/host?key=${hostKey}`;
  return { ports, hostUrl, urlsFor, hub, close };
}

export function banner(server, config) {
  const lines = ['', '  Saturday English · Live Classroom', ''];
  if (config.httpPort && server.ports.http !== config.httpPort) {
    lines.push(`  Port ${config.httpPort} was busy, so this window uses ${server.ports.http}. Is another classroom window open?`, '');
  }
  lines.push(`  Teacher link (this computer):  ${server.hostUrl}`, '  Student address (same Wi-Fi):');
  for (const url of server.urlsFor('CODE')) lines.push(`    ${url.replace('/?code=CODE', '/')}`);
  lines.push(
    '',
    '  >> Keep this window open during the class.',
    '  >> If Windows asks, allow access on private networks so students can connect.',
    '  Students accept the security warning once. Press Ctrl+C to stop.',
    '',
  );
  return lines.join('\n');
}

/** A double-clicked window must not vanish before the message can be read. */
function stop(message) {
  console.error(`\n${message}`);
  if (!PACKAGED || !process.stdin.isTTY) process.exit(1);
  console.error('\nPress Enter to close this window.');
  process.stdin.once('data', () => process.exit(1));
}

export async function main() {
  const config = loadConfig();
  if (!existsSync(path.join(config.publicDir, 'index.html'))) {
    return stop('Files are missing. Extract the whole .zip first (right-click → “Extract all”), then open the app from the extracted folder.');
  }
  try {
    // The window stays quiet during a class: the banner, who joins and leaves, and errors.
    const log = (line) => console.log(`  ${new Date().toTimeString().slice(0, 5)}  ${line}`);
    const server = await startServer({ ...config, log });
    console.log(banner(server, config));
    if (!config.noOpen) openBrowser(server.hostUrl);
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => server.close().then(() => process.exit(0)));
  } catch (err) {
    stop(err.code === 'EADDRINUSE'
      ? `No free port near ${err.port}. Close other classroom windows (or set PORT / HTTPS_PORT) and try again.`
      : `The classroom could not start: ${err.stack || err.message}`);
  }
}

if (!PACKAGED && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.dirname, 'index.js')) main();
