// Entry point: HTTP + HTTPS + WebSocket on /ws (SPEC §1–2).
import http from 'node:http';
import https from 'node:https';
import { spawn } from 'node:child_process';
import path from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { loadConfig, ROOT } from './config.js';
import { loadCertificate } from './certs.js';
import { loadHostKey } from './hostkey.js';
import { lanAddresses } from './net.js';
import { ContentStore } from './content.js';
import { Storage } from './storage.js';
import { Hub } from './ws.js';
import { Tunnel } from './tunnel.js';

const listen = (server, port) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, () => resolve(server.address().port));
});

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
  const ips = lanAddresses();
  const hostKey = loadHostKey(config.dataDir);
  const content = new ContentStore(config.contentDir);
  const storage = new Storage(config.dataDir);
  const ports = {};
  const urlsFor = (code) => (ips.length ? ips : ['localhost']).map((ip) => `https://${ip}:${ports.https}/?code=${code}`);
  const hub = new Hub({ content, storage, hostKey, urlsFor });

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
  app.get(['/host', '/host/'], (req, res) => res.sendFile(path.join(config.publicDir, 'host', 'index.html')));
  app.use('/media', express.static(config.mediaDir));
  app.use('/audio', express.static(path.join(config.contentDir, 'audio'), { index: false }));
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

  hub.tunnel = new Tunnel({
    binDir: path.join(ROOT, 'bin'), port: ports.http, onChange: (status) => hub.tunnelChanged(status),
  });
  // Never leave the public link running after the classroom closes.
  process.once('exit', () => hub.tunnel.kill());

  const close = async () => {
    clearInterval(heartbeat);
    hub.tunnel.stop();
    storage.flush();
    for (const ws of wss.clients) ws.terminate();
    await Promise.all([httpServer, httpsServer].map((s) => new Promise((r) => { s.closeAllConnections(); s.close(r); })));
  };
  const hostUrl = `http://localhost:${ports.http}/host?key=${hostKey}`;
  return { ports, hostUrl, urlsFor, hub, close };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.dirname, 'index.js');
if (isMain) {
  const config = loadConfig();
  try {
    const server = await startServer(config);
    console.log('\n  Saturday English · Live Classroom\n');
    console.log(`  Teacher (this computer):  ${server.hostUrl}`);
    console.log('  Students (same Wi-Fi):');
    for (const url of server.urlsFor('CODE')) console.log(`    ${url.replace('/?code=CODE', '/')}`);
    console.log('  Students accept the certificate warning once. Press Ctrl+C to stop.\n');
    if (!config.noOpen) openBrowser(server.hostUrl);
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => server.close().then(() => process.exit(0)));
  } catch (err) {
    if (err.code !== 'EADDRINUSE') throw err;
    console.error(`Port ${err.port} is already in use. Is the classroom already running? (Override with PORT / HTTPS_PORT.)`);
    process.exit(1);
  }
}
