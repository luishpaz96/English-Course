// Runs a packaged build the way a teacher would: from a folder with spaces and accents.
//   npm run package -- --target linux && node tools/package/smoke.js linux
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const target = process.argv[2] || (process.platform === 'win32' ? 'win' : 'linux');
const built = path.join(import.meta.dirname, '..', '..', 'dist', target, 'Saturday English');
const temp = mkdtempSync(path.join(os.tmpdir(), 'se smoke '));
const home = path.join(temp, 'Luis Hernández', '.perfil');
const folder = path.join(home, 'Saturday English');
mkdirSync(home, { recursive: true });
cpSync(built, folder, { recursive: true });
const exe = path.join(folder, target === 'win' ? 'Saturday English.exe' : 'Saturday English');
chmodSync(exe, 0o755);

const children = [];
const until = (check, what, ms = 20_000) => new Promise((resolve, reject) => {
  const started = Date.now();
  const poll = () => {
    const value = check();
    if (value) return resolve(value);
    if (Date.now() - started > ms) return reject(new Error(`Timed out waiting for ${what}`));
    setTimeout(poll, 25);
  };
  poll();
});

async function start(env = {}) {
  const child = spawn(exe, [], { cwd: os.tmpdir(), env: { ...process.env, NO_OPEN: '1', ...env } });
  children.push(child);
  const app = { child, out: '' };
  child.stdout.on('data', (d) => { app.out += d; });
  child.stderr.on('data', (d) => { app.out += d; });
  await until(() => app.out.includes('Press Ctrl+C') || child.exitCode !== null, `the banner\n${app.out}`);
  assert.equal(child.exitCode, null, app.out);
  app.hostUrl = new URL(/http:\/\/localhost:\d+\/host\?key=\S+/.exec(app.out)[0]);
  app.httpsPort = Number(/https:\/\/[^\s:]+:(\d+)\//.exec(app.out)[1]);
  return app;
}

const stop = async (app) => {
  app.child.kill();
  await until(() => app.child.exitCode !== null || app.child.signalCode, 'the app to stop');
};

function get(lib, url, options = {}) {
  return new Promise((resolve, reject) => {
    lib.get(url, options, (res) => {
      const chunks = [];
      res.on('data', (d) => chunks.push(d));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

function socket(url, options) {
  const ws = new WebSocket(url, options);
  const messages = [];
  ws.on('message', (data, binary) => { if (!binary) messages.push(JSON.parse(data)); });
  return {
    open: () => new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); }),
    send: (t, payload = {}) => ws.send(JSON.stringify({ t, ...payload })),
    next: (t, match = () => true) => until(() => messages.find((m) => m.t === t && match(m)), t),
    close: () => ws.close(),
  };
}

// Something else is using port 3000: the app must move on.
const blocker = net.createServer();
await new Promise((resolve) => { blocker.once('error', resolve); blocker.listen(3000, resolve); });

try {
  let app = await start();
  console.log(app.out);
  assert.notEqual(Number(app.hostUrl.port), 3000);
  assert.match(app.out, /Keep this window open/);
  assert.ok(existsSync(path.join(folder, 'data', 'host-key.txt')), 'data/ is next to the app');

  const page = await get(http, app.hostUrl);
  assert.equal(page.status, 200);
  assert.match(page.body.toString(), /Teacher/);
  for (const file of ['/shared/grading.js', '/vendor/marked.esm.js', '/api/qr?text=hi']) {
    assert.equal((await get(http, new URL(file, app.hostUrl))).status, 200, file);
  }

  const host = socket(`ws://localhost:${app.hostUrl.port}/ws`);
  await host.open();
  host.send('hello', { role: 'host', hostKey: app.hostUrl.searchParams.get('key'), clientId: 'smoke-host' });
  await host.next('welcome');
  host.send('createClass', { ref: 'advanced/c1/c1-01' });
  const lesson = await host.next('welcome', (m) => m.room);

  // Trust exactly the certificate the app made, as a student does by accepting the warning.
  const tls = { ca: readFileSync(path.join(folder, 'data', 'certs', 'cert.pem')), servername: 'localhost' };
  const student = socket(`wss://localhost:${app.httpsPort}/ws`, tls);
  await student.open();
  student.send('hello', { role: 'student', name: 'Valeria', code: lesson.room.code, clientId: 'smoke-student' });
  const welcome = await student.next('welcome');
  assert.ok(!JSON.stringify(welcome.content).includes('"answers"'));

  const exercise = lesson.content.sections.find((s) => s.type === 'exercise' && s.kind === 'gap');
  host.send('activity', { activity: { kind: 'exercise', sectionId: exercise.id } });
  const pushed = await student.next('activity');
  const item = exercise.items[0];
  student.send('answer', { activityId: pushed.activity.id, sectionId: exercise.id, answers: { [item.n]: item.answers[0].split(' / ')[0] }, final: true });
  const graded = await student.next('graded');
  assert.equal(graded.items[item.n].status, 'correct');
  console.log('graded: correct');

  const dialogue = lesson.content.sections.find((s) => s.type === 'dialogue');
  assert.ok(dialogue.audio, 'the recording is in the package');
  const audio = await get(https, `https://localhost:${app.httpsPort}${dialogue.audio}`, { ...tls, headers: { cookie: `se_class=${welcome.mediaToken}`, range: 'bytes=0-99' } });
  assert.deepEqual([audio.status, audio.headers['content-type'], audio.body.length], [206, 'audio/mpeg', 100]);
  console.log('audio: 206 audio/mpeg');

  host.close();
  student.close();
  await stop(app);

  // The folder can't be written: data goes to the user's profile instead.
  rmSync(path.join(folder, 'data'), { recursive: true, force: true });
  writeFileSync(path.join(folder, 'data'), 'in the way');
  const profile = path.join(temp, 'AppData');
  mkdirSync(profile);
  app = await start({ APPDATA: profile, HOME: profile });
  assert.ok(readdirSync(profile, { recursive: true }).some((f) => String(f).endsWith('host-key.txt')));
  console.log('read-only folder: data saved in the user profile');
  await stop(app);

  console.log('\nSMOKE TEST PASSED');
} finally {
  for (const child of children) if (child.exitCode === null) child.kill();
  blocker.close();
  rmSync(temp, { recursive: true, force: true });
}
