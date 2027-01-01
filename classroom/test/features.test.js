import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { EventEmitter } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { ClassRoom } from '../server/room.js';
import { ContentStore, stripForStudent } from '../server/content.js';
import { audioCommand, parseYouTube, sharedLink, position } from '../server/media.js';
import { practiceItems } from '../server/pron-items.js';
import { resultsCsv, csvCell } from '../server/export.js';
import { Tunnel, assetFor, download, untar } from '../server/tunnel.js';
import { compareAnswer, gradeItem, optionalForms, scorePronunciation, numberWords } from '../public/shared/grading.js';
import { createVad } from '../public/shared/codec.js';
import { mayFetchAudio, cookies } from '../server/access.js';
import { listen } from '../server/index.js';
import { Hub, MESSAGES } from '../server/ws.js';
import { lanInterfaces, addressBook } from '../server/net.js';
import { loadCertificate } from '../server/certs.js';
import http from 'node:http';

function setup() {
  let time = 1000;
  const room = new ClassRoom({ ref: 'x', now: () => (time += 10) });
  room.join({ clientId: 'h', role: 'host' });
  const [ana, ben] = ['Ana', 'Ben'].map((name) => room.join({ clientId: name, name }).participant);
  return { room, ana, ben };
}

test('captions: off by default, same space plus the teacher, final lines kept', () => {
  const { room, ana, ben } = setup();
  assert.equal(room.caption('host', 'hello', true), null);
  room.captionsOn = true;
  assert.equal(room.caption(ana.id, 'may I?', true), null, 'no floor, no captions');
  assert.deepEqual(room.caption('host', 'hel', false).to, ['host', ana.id, ben.id]);
  assert.equal(room.transcript.length, 0);
  room.setFloor(ana.id, true);
  assert.equal(room.caption(ana.id, '  I   agree ', true).caption.text, 'I agree');
  assert.deepEqual(room.transcript.map((e) => [e.name, e.text]), [['Ana', 'I agree']]);
  const r = room.createBreakout();
  room.assign(ana.id, r.id);
  room.openBreakouts();
  assert.deepEqual(room.caption(ana.id, 'in here', true).to, ['host', ana.id]);
  assert.deepEqual(room.caption('host', 'main room', true).to, ['host', ben.id]);
  room.setBroadcasting(true);
  assert.equal(room.caption('host', 'everyone', true).to.length, 3);
});

test('chat permissions: class, rooms, private, switched off and deleted', () => {
  const { room, ana, ben } = setup();
  const everyone = room.postChat(ana.id, { text: 'hi all' });
  assert.equal(everyone.scope, 'class');
  const secret = room.postChat(ana.id, { text: 'help', to: 'host' });
  assert.deepEqual([room.canRead('host', secret), room.canRead(ana.id, secret), room.canRead(ben.id, secret)], [true, true, false]);
  assert.equal(room.postChat(ana.id, { text: 'psst', to: ben.id }).scope, 'class', 'students cannot whisper to each other');
  const reply = room.postChat('host', { text: 'sure', to: ana.id });
  assert.equal(room.canRead(ben.id, reply), false);
  assert.equal(room.postChat('host', { text: 'x', to: 'nobody' }), null);
  const r = room.createBreakout();
  room.assign(ana.id, r.id);
  room.openBreakouts();
  const inRoom = room.postChat(ana.id, { text: 'room talk' });
  assert.deepEqual([inRoom.scope, room.canRead(ben.id, inRoom), room.canRead('host', inRoom)], [r.id, false, true]);
  room.chatOn = false;
  assert.equal(room.postChat(ben.id, { text: 'no' }), null);
  assert.equal(room.postChat(ben.id, { text: 'no', to: 'host' }), null);
  assert.ok(room.postChat('host', { text: 'teacher still can', to: 'class' }));
  assert.ok(room.deleteChat(everyone.id));
  assert.ok(!room.chatFor(ben.id).some((m) => m.id === everyone.id));
  assert.equal(room.postChat('host', { text: ' \u0000 ' }), null);
});

test('synchronised audio: play, pause, resume, seek, stop', () => {
  const track = { src: '/audio/a.mp3', title: 'A' };
  let a = audioCommand(null, { op: 'play' }, track, 10_000);
  assert.deepEqual([a.playing, a.position], [true, 0]);
  assert.equal(position(a, 14_000), 4);
  a = audioCommand(a, { op: 'pause' }, null, 15_000);
  assert.deepEqual([a.playing, a.position, position(a, 99_000)], [false, 5, 5]);
  a = audioCommand(a, { op: 'play' }, null, 20_000);
  assert.equal(position(a, 21_000), 6);
  a = audioCommand(a, { op: 'seek', at: 30 }, null, 22_000);
  assert.deepEqual([a.position, a.playing], [30, true]);
  assert.equal(audioCommand(a, { op: 'stop' }, null, 0), null);
  assert.equal(audioCommand(null, { op: 'pause' }, null, 0), null);
});

test('shared links: YouTube videos are embedded, other web pages become cards', () => {
  const id = 'dQw4w9WgXcQ';
  for (const url of [`https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}`, `https://m.youtube.com/shorts/${id}`]) {
    assert.equal(parseYouTube(url).videoId, id, url);
  }
  assert.equal(parseYouTube(`https://youtu.be/${id}?t=1m30s`).start, 90);
  assert.equal(parseYouTube('https://www.youtube.com/results?search_query=x'), null);
  assert.equal(parseYouTube(`https://evil.example/watch?v=${id}`), null);
  assert.equal(sharedLink('https://dictionary.cambridge.org').kind, 'link');
  assert.equal(sharedLink('javascript:alert(1)'), null);
});

test('recordings are attached from content/audio, and exam audio stays with the teacher', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-audio-'));
  const write = (file, data) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), typeof data === 'string' ? data : JSON.stringify(data));
  };
  write('course1/a1/a1-01.json', { id: 'a1-01', sections: [{ id: 'dialogue-1', type: 'dialogue', lines: [], audio: null }] });
  write('exams/a1-final.json', { id: 'a1-final', parts: [{ title: 'Listening', script: 'Hi', sections: [] }] });
  const store = new ContentStore(dir);
  assert.equal(store.get('course1/a1/a1-01').sections[0].audio, null);
  write('audio/a1-01/dialogue-1.mp3', 'x');
  write('audio/a1-01/dialogue-1.cues.json', [{ line: 0, start: 0, end: 1 }]);
  write('audio/a1-final/part-1.mp3', 'x');
  const section = store.get('course1/a1/a1-01').sections[0];
  assert.deepEqual([section.audio, section.cues.length], ['/audio/a1-01/dialogue-1.mp3', 1]);
  const exam = store.get('exams/a1-final');
  assert.equal(exam.parts[0].audio, '/audio/a1-final/part-1.mp3');
  assert.equal(stripForStudent(exam).parts[0].audio, undefined);
});

test('optional words in parentheses may be typed or left out', () => {
  const key = "She admitted (that) the room hadn't been clean.";
  assert.equal(optionalForms(key).length, 2);
  for (const given of ["She admitted that the room hadn't been clean", "she admitted the room had not been clean"]) {
    assert.equal(compareAnswer(given, key), 'correct', given);
    assert.equal(gradeItem({ prompt: '', answers: [key] }, given, { kind: 'transform' }).status, 'correct');
  }
  assert.equal(compareAnswer('(the) lot', '(a) lot'), 'wrong');
});

test('pronunciation scoring: alignment, contractions, numbers, best alternative', () => {
  const perfect = scorePronunciation("I'm going to the station.", ['I am going to the station']);
  assert.equal(perfect.score, 100);
  const some = scorePronunciation('Could you point me in the right direction?', ['could you paint me in the direction']);
  assert.deepEqual(some.words.filter((w) => w.status !== 'correct').map((w) => [w.word, w.status]), [['point', 'wrong'], ['right', 'missing']]);
  assert.equal(some.score, 75);
  assert.equal(scorePronunciation('It costs twenty-five pounds at 5:30.', ['it costs £25 at five thirty']).score, 100);
  assert.equal(scorePronunciation('the second left', ['the 2nd left']).score, 100);
  assert.equal(scorePronunciation('hello there', ['yellow bear', 'hello there']).heard, 'hello there');
  assert.equal(scorePronunciation('hello', []).score, 0);
  assert.ok(scorePronunciation('hello', ['well hello to you all']).score < 100, 'extra words cost something');
  assert.equal(numberWords(145), 'one hundred and forty five');
});

test('practice sentences come from dialogues, vocabulary and pronunciation boxes', () => {
  const dialogue = practiceItems({ type: 'dialogue', audio: '/audio/x.mp3', cues: [{ line: 1, start: 2, end: 3 }], lines: [{ note: 'n' }, { speaker: 'A', text: 'Hi (waves) there…' }] });
  assert.deepEqual(dialogue, [{ itemId: 'p1', text: 'Hi there', speaker: 'A', audio: '/audio/x.mp3', start: 2, end: 3 }]);
  assert.deepEqual(practiceItems({ type: 'vocab', items: [{ term: 'on a whim / on impulse' }] }).map((i) => i.text), ['on impulse']);
  assert.deepEqual(practiceItems({ type: 'pron', body: '**Careful** *Would you mind…?* · *Did you say left?* and *you*' }).map((i) => i.text), ['Would you mind?', 'Did you say left?']);
  assert.deepEqual(practiceItems({ type: 'pron', body: '| Noun | Adjective |\n|---|---|\n| aNALysis | anaLYTical |' }).map((i) => i.text), ['aNALysis', 'anaLYTical']);
  assert.equal(practiceItems(null, ['One.', '', 'One.']).length, 1);
});

test('echo guard raises the bar only while asked to', () => {
  const vad = createVad({ preroll: 0 });
  assert.equal(vad(1, 0.03, 0.06).length, 0);
  assert.equal(vad(2, 0.1, 0.06).length, 1);
  const open = createVad({ preroll: 0 });
  assert.equal(open(1, 0.03).length, 1);
});

test('CSV: answers, pronunciation and exam totals; no spreadsheet formulas', () => {
  const { room, ana } = setup();
  const exercise = { id: 'ex-1', kind: 'gap', items: [{ n: 1, prompt: '___', answers: ['am'] }] };
  const parts = [{ title: 'Grammar', points: 10 }, { title: 'Speaking', points: 5 }];
  room.sheet({ activityId: 'e', ref: 'x', kind: 'exam', title: 'Test, final', parts, exercises: [{ exercise, part: 0 }] });
  room.submit({ studentId: ana.id, activityId: 'e', exercise, answers: { 1: 'am' }, final: true });
  room.setScore({ studentId: ana.id, activityId: 'e', part: 1, points: 4 });
  room.pronunciationSheet({ activityId: 'p', ref: 'x', title: 'Say it', items: [{ itemId: 'p1', text: 'Hello' }] });
  room.pronounce({ studentId: ana.id, activityId: 'p', itemId: 'p1', alternatives: ['=cmd'] });
  const csv = resultsCsv(room, '2027-01-02');
  assert.ok(csv.startsWith('\uFEFFClass,Date,Student'));
  assert.match(csv, /"Test, final",ex-1 1,am,correct,\r\n/);
  assert.match(csv, /Exam total,,,14\/15/);
  assert.match(csv, /Say it,Hello,'=cmd,last 0,0/);
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('-3'), '-3');
});

test('tunnel: release files, tgz extraction and a clear download error', async () => {
  assert.equal(assetFor('win32', 'x64'), 'cloudflared-windows-amd64.exe');
  assert.equal(assetFor('darwin', 'arm64'), 'cloudflared-darwin-arm64.tgz');
  assert.equal(assetFor('linux', 'x64'), 'cloudflared-linux-amd64');
  assert.equal(assetFor('aix', 'ppc64'), null);
  const header = Buffer.alloc(512);
  header.write('cloudflared');
  header.write('00000003000\0', 124);
  const tgz = gzipSync(Buffer.concat([header, Buffer.alloc(1536, 7), Buffer.alloc(1024)]));
  assert.equal(untar(tgz, 'cloudflared').length, 1536);

  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-bin-'));
  await assert.rejects(download(dir, { platform: 'win32', arch: 'x64', fetcher: async () => ({ ok: false, status: 404 }) }), /Could not download cloudflared \(HTTP 404\).*cloudflared\.exe/);
  const file = await download(dir, { platform: 'win32', arch: 'x64', fetcher: async () => ({ ok: true, arrayBuffer: async () => new Uint8Array(2000).fill(1).buffer }) });
  assert.equal(readFileSync(file).length, 2000);
});

test('tunnel: finds the public address, reports failures and stops the process', async () => {
  const states = [];
  let child;
  const run = () => {
    child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), killed: false });
    child.kill = () => { child.killed = true; };
    return child;
  };
  const tunnel = new Tunnel({ binDir: 'x', port: 3000, run, find: () => 'cloudflared', onChange: (s) => states.push(s.state) });
  await tunnel.start();
  child.stderr.emit('data', 'INF |  https://api.trycloudflare.com ignored\n');
  child.stderr.emit('data', 'INF |  https://quiet-river-12.trycloudflare.com  |\n');
  assert.equal(tunnel.status.url, 'https://quiet-river-12.trycloudflare.com');
  tunnel.stop();
  assert.ok(child.killed);
  await tunnel.start();
  child.emit('exit', 1);
  assert.equal(tunnel.status.state, 'error');
  assert.deepEqual(states, ['starting', 'online', 'off', 'starting', 'error']);

  const broken = new Tunnel({ binDir: 'x', port: 1, find: () => null, get: async () => { throw new Error('Could not download cloudflared'); } });
  await broken.start();
  assert.deepEqual([broken.status.state, broken.status.message], ['error', 'Could not download cloudflared']);
});

test('recordings need the class token while online; exam files are the teacher’s to play', () => {
  const room = new ClassRoom({ ref: 'x' });
  const ask = (token, extra = {}) => mayFetchAudio({ file: 'a/b.mp3', token, room, online: true, isExam: false, ...extra });
  assert.equal(ask({}), false);
  assert.equal(ask({ student: 'guess' }), false);
  assert.equal(ask({ student: room.tokens.student }), true);
  assert.equal(ask({}, { online: false }), true);
  assert.equal(ask({}, { room: null }), false);
  assert.equal(ask({ student: room.tokens.student }, { isExam: true, online: false }), false);
  assert.equal(ask({ host: room.tokens.host }, { isExam: true }), true);
  room.media.audio = { src: '/audio/a/b.mp3' };
  assert.equal(ask({ student: room.tokens.student }, { isExam: true }), true);
  assert.deepEqual(cookies('se_class=abc; other=1'), { se_class: 'abc', other: '1' });
});

test('a busy port moves on to the next free one', async () => {
  const a = http.createServer();
  const b = http.createServer();
  const port = await listen(a, 0);
  assert.ok((await listen(b, port)) > port);
  a.close();
  b.close();
});

test('names that would break the saved results are refused', () => {
  const room = new ClassRoom({ ref: 'x' });
  assert.throws(() => room.join({ clientId: 'c', name: '__proto__' }));
});

const fakeSocket = (hub) => {
  const socket = new EventEmitter();
  Object.assign(socket, { readyState: 1, got: [], send(data) { this.got.push(JSON.parse(data)); }, close() {} });
  hub.attach(socket, '10.0.0.9');
  socket.say = (msg) => socket.emit('message', Buffer.from(JSON.stringify(msg)), false);
  return socket;
};

test('students cannot trigger teacher actions, and a looping client is ignored', () => {
  const log = [];
  const content = { get: () => ({ course: 'course1', sections: [] }), index: () => ({ courses: [], exams: [] }) };
  const hub = new Hub({ content, storage: { scheduleSave() {} }, hostKey: 'k'.repeat(20), urlsFor: () => [], log: (l) => log.push(l) });
  const host = fakeSocket(hub);
  host.say({ t: 'hello', role: 'host', clientId: 'h', hostKey: 'k'.repeat(20) });
  host.say({ t: 'createClass', ref: 'course1/a1/a1-01' });
  const student = fakeSocket(hub);
  student.say({ t: 'hello', role: 'host', clientId: 's', hostKey: 'wrong' });
  assert.equal(student.got.at(-1).code, 'bad-key');
  student.say({ t: 'hello', role: 'student', clientId: 's', name: 'Ana', code: hub.room.code });
  assert.deepEqual(log, ['Ana joined']);

  // A payload every teacher message accepts: the teacher's copy gets through, the student's must not.
  const base = { ref: 'x', on: true, id: 's1', give: true, openMic: true, op: 'play', kind: 'audio', activity: { kind: 'blank' },
    activityId: 'a', what: 'answers', studentId: 's1', sectionId: 'e', n: 1, status: 'correct', part: 0, points: 1, ip: '1.2.3.4' };
  const teacherOnly = Object.keys(MESSAGES).filter((t) => MESSAGES[t][0] === 'host');
  assert.ok(teacherOnly.length > 15);
  const called = [];
  for (const t of teacherOnly) hub[`on_${t}`] = (msg, client) => called.push([t, client.role]);
  for (const t of teacherOnly) {
    const msg = { ...base, t, ...(t === 'chatDelete' ? { id: 1 } : {}) };
    student.say(msg);
    host.say(msg);
  }
  assert.deepEqual(called, teacherOnly.map((t) => [t, 'host']));

  for (let i = 0; i < 2000; i++) student.say({ t: 'ping', ts: i });
  assert.ok(student.got.filter((m) => m.t === 'pong').length < 200);
  student.emit('close');
  assert.deepEqual(log, ['Ana joined', 'Ana left']);
});

test('several network adapters: the best first, the choice remembered, the certificate follows', async () => {
  const net = (address) => [{ family: 'IPv4', internal: false, address }];
  const found = lanInterfaces({ 'Radmin VPN': net('26.1.2.3'), Ethernet: net('169.254.3.3'), 'Wi-Fi': net('192.168.1.20'), 'Ethernet 2': net('10.0.0.5') });
  assert.deepEqual(found.map((f) => f.ip), ['192.168.1.20', '10.0.0.5', '26.1.2.3']);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-net-'));
  const book = addressBook(dir, found);
  assert.equal(book.choose('8.8.8.8'), false);
  assert.equal(book.choose('10.0.0.5'), true);
  assert.equal(addressBook(dir, found).ips()[0], '10.0.0.5');

  const first = await loadCertificate(dir, ['192.168.1.20', '10.0.0.5']);
  assert.equal((await loadCertificate(dir, ['10.0.0.5', '192.168.1.20'])).cert, first.cert);
  assert.notEqual((await loadCertificate(dir, ['192.168.1.21'])).cert, first.cert);
  rmSync(dir, { recursive: true });
});
