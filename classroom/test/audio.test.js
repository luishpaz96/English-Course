import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ClassRoom } from '../server/room.js';
import { route, recipients, createLimiter, CLIENT_FRAME } from '../server/audio-router.js';
import { encodeSample, decodeSample, encodeFrame, decodeFrame, createVad, levelByte } from '../public/shared/codec.js';

function setup() {
  const room = new ClassRoom({ ref: 'x' });
  room.join({ clientId: 'h', role: 'host' });
  const [ana, ben, cat] = ['Ana', 'Ben', 'Cat'].map((name) => room.join({ clientId: name, name }).participant);
  return { room, ana, ben, cat, host: room.participants.get('host') };
}
const frame = (level = 40) => Buffer.from(encodeFrame(new Float32Array(320).fill(0.1), level, 513));
const to = (room, p) => recipients(room, p.id).sort();

test('main room: the teacher is always heard, students need the floor or open mic', () => {
  const { room, ana, ben, cat, host } = setup();
  assert.deepEqual(to(room, host), [ana.id, ben.id, cat.id]);
  assert.deepEqual(to(room, ana), []);
  room.setFloor(ana.id, true);
  assert.deepEqual(to(room, ana), ['host', ben.id, cat.id]);
  assert.deepEqual(to(room, ben), []);
  room.setOpenMic(true);
  assert.deepEqual(to(room, ben), ['host', ana.id, cat.id]);
  room.mute(ben.id);
  assert.deepEqual(to(room, ben), [], 'muted students are dropped even with open mic');
  room.mute(ben.id, false);
  assert.equal(to(room, ben).length, 3);
});

test('breakout rooms are isolated; the teacher joins one; broadcast reaches everyone', () => {
  const { room, ana, ben, cat, host } = setup();
  const r1 = room.createBreakout();
  const r2 = room.createBreakout();
  room.assign(ana.id, r1.id);
  room.assign(ben.id, r1.id);
  room.assign(cat.id, r2.id);
  room.openBreakouts();
  assert.deepEqual(to(room, ana), [ben.id]);
  assert.deepEqual(to(room, cat), []);
  assert.deepEqual(to(room, host), []);
  room.hostGo(r1.id);
  assert.deepEqual(to(room, ana), ['host', ben.id]);
  assert.deepEqual(to(room, host), [ana.id, ben.id]);
  room.mute(ana.id);
  assert.deepEqual(to(room, ana), []);
  room.setBroadcasting(true);
  assert.deepEqual(to(room, host), [ana.id, ben.id, cat.id]);
  room.setBroadcasting(false);
  assert.deepEqual(to(room, host), [ana.id, ben.id]);
});

test('offline people neither send nor receive; bad frames are dropped', () => {
  const { room, ana, ben, host } = setup();
  room.disconnect(ben.id);
  assert.ok(!to(room, host).includes(ben.id));
  assert.equal(route(room, ana.id, frame()), null, 'no floor');
  assert.equal(route(room, 'nobody', frame()), null);
  assert.equal(route(room, 'host', Buffer.alloc(10)), null);
  assert.equal(route(room, 'host', Buffer.alloc(CLIENT_FRAME)), null, 'wrong type byte');
  assert.equal(route(null, 'host', frame()), null);
});

test('forwarded frames carry the speaker and keep level, sequence and payload', () => {
  const { room, host } = setup();
  const input = frame(77);
  const { data } = route(room, 'host', input);
  assert.equal(data.length, 6 + 320);
  const decoded = decodeFrame(data);
  assert.deepEqual([decoded.level, decoded.seq, decoded.source, decoded.samples.length], [77, 513, host.shortId, 320]);
  assert.deepEqual(data.subarray(6), input.subarray(4));
});

test('flood limiter', () => {
  let time = 0;
  const allow = createLimiter({ rate: 10, burst: 2, now: () => time });
  assert.deepEqual([allow(), allow(), allow()], [true, true, false]);
  time = 100;
  assert.deepEqual([allow(), allow()], [true, false]);
});

test('μ-law matches G.711 and round-trips closely', () => {
  assert.equal(encodeSample(0), 0xff);
  assert.equal(encodeSample(1), 0x80);
  assert.equal(encodeSample(-1), 0x00);
  for (const x of [-0.9, -0.2, -0.01, 0.003, 0.05, 0.5, 0.95]) {
    assert.ok(Math.abs(decodeSample(encodeSample(x)) - x) <= Math.abs(x) * 0.05 + 0.001, String(x));
  }
  assert.equal(levelByte(0), 0);
  assert.equal(levelByte(1), 255);
});

test('voice detection: pre-roll, 300 ms hangover, silence is not sent', () => {
  const vad = createVad();
  const quiet = [1, 2, 3].flatMap((i) => vad(i, 0.001));
  assert.deepEqual(quiet, []);
  assert.deepEqual(vad(4, 0.2), [2, 3, 4]);
  let after = 0;
  for (let i = 0; i < 40; i++) after += vad(i, 0.001).length;
  assert.equal(after, 15);
});

/** Load a worklet file with stand-ins for the AudioWorklet globals. */
function worklet(file, sampleRate) {
  let Processor;
  const posted = [];
  vm.runInNewContext(readFileSync(path.join(import.meta.dirname, '..', 'public', 'shared', file), 'utf8'), {
    sampleRate, Float32Array, Map, Math,
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage: (m) => posted.push(m) }; } },
    registerProcessor: (name, cls) => { Processor = cls; },
  });
  return { node: new Processor(), posted };
}

for (const rate of [48000, 44100, 16000]) {
  test(`capture worklet resamples ${rate} Hz to 320-sample frames at 16 kHz`, () => {
    const { node, posted } = worklet('capture-worklet.js', rate);
    const blocks = Math.ceil(rate / 128);
    for (let i = 0; i < blocks; i++) node.process([[new Float32Array(128).fill(0.5)]]);
    assert.ok(Math.abs(posted.length - 50) <= 1, `${posted.length} frames per second`);
    assert.ok(posted.every((f) => f.length === 320 && f.every((x) => Math.abs(x - 0.5) < 1e-6)));
  });
}

test('playback jitter buffer: starts after 3 frames, drops old ones, silent on underrun', () => {
  const { node } = worklet('playback-worklet.js', 16000);
  const push = (value) => node.port.onmessage({ data: { source: 2, samples: new Float32Array(320).fill(value) } });
  const pull = () => { const out = new Float32Array(320); node.process([], [[out]]); return out[0]; };
  push(0.1);
  push(0.2);
  assert.equal(pull(), 0, 'still buffering');
  push(0.3);
  assert.ok(Math.abs(pull() - 0.1) < 1e-6);
  for (let i = 1; i <= 14; i++) push(i / 100);
  assert.ok(Math.abs(pull() - 0.05) < 1e-6, 'only the newest 10 frames are kept');
  for (let i = 0; i < 9; i++) pull();
  assert.equal(pull(), 0);
  push(0.4);
  assert.equal(pull(), 0, 'buffers again after running dry');
});

test('two voices are mixed and resampled to the device rate', () => {
  const { node } = worklet('playback-worklet.js', 48000);
  for (const source of [1, 2]) {
    for (let i = 0; i < 3; i++) node.port.onmessage({ data: { source, samples: new Float32Array(320).fill(0.25) } });
  }
  const out = new Float32Array(960);
  node.process([], [[out]]);
  assert.ok(out.every((x) => Math.abs(x - 0.5) < 1e-6));
});
