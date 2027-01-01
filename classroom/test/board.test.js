import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyOp, newBoard, currentPage } from '../public/shared/board-state.js';
import { cleanOp, mayDo, saveImage } from '../server/board.js';
import { Hub } from '../server/ws.js';
import { Storage } from '../server/storage.js';

const stroke = (id, extra = {}) => ({ id, kind: 'pen', color: '#000000', size: 0.005, points: [[0.1, 0.1]], ...extra });

test('board: strokes, pages, undo and redo', () => {
  const board = newBoard();
  const add = (id, by) => applyOp(board, { type: 'add', pageId: 'p1', item: stroke(id) }, by);
  add('a', 'host');
  add('b', 's2');
  add('c', 'host');
  assert.equal(applyOp(board, { type: 'points', pageId: 'p1', id: 'a', points: [[0.2, 0.2]] }, 's2'), false, 'not their stroke');
  applyOp(board, { type: 'undo', pageId: 'p1' }, 's2');
  assert.deepEqual(currentPage(board).items.map((i) => i.id), ['a', 'c']);
  applyOp(board, { type: 'redo', pageId: 'p1' }, 's2');
  assert.deepEqual(currentPage(board).items.map((i) => i.id), ['a', 'c', 'b']);
  applyOp(board, { type: 'clear', pageId: 'p1' }, 'host');
  assert.equal(currentPage(board).items.length, 0);
  applyOp(board, { type: 'undo', pageId: 'p1' }, 'host');
  assert.equal(currentPage(board).items.length, 3, 'a cleared page can be brought back');
  applyOp(board, { type: 'addPage' }, 'host');
  assert.deepEqual([board.page, board.pages.length, currentPage(board).items.length], [1, 2, 0]);
});

test('board: only clean changes, and students only when at the board', () => {
  assert.equal(cleanOp({ type: 'add', pageId: 'p1', item: stroke('a', { color: 'red;x' }) }), null);
  assert.equal(cleanOp({ type: 'add', pageId: 'p1', item: stroke('a', { points: Array(201).fill([0, 0]) }) }), null);
  assert.equal(cleanOp({ type: 'add', pageId: 'p1', item: { id: 'i', kind: 'image', src: 'https://evil.example/x.png', x: 0, y: 0, w: 0.5, h: 0.5 } }), null);
  assert.equal(cleanOp({ type: '__proto__' }), null);
  assert.equal('extra' in cleanOp({ type: 'add', pageId: 'p1', item: stroke('a', { extra: 1 }) }).item, false);
  const board = newBoard();
  const add = cleanOp({ type: 'add', pageId: 'p1', item: stroke('a') });
  assert.equal(mayDo(board, add, 's2'), false);
  board.writer = 's2';
  assert.equal(mayDo(board, add, 's2'), false, 'the board is hidden');
  board.shown = true;
  assert.equal(mayDo(board, add, 's2'), true);
  assert.equal(mayDo(board, add, 's3'), false);
  for (const type of ['clear', 'addPage', 'page', 'writer', 'show', 'exercise', 'check', 'move', 'remove', 'reset']) {
    assert.equal(mayDo(board, { type, pageId: 'p1' }, 's2'), false, type);
  }
});

test('board: pictures are recognised by their bytes', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-img-'));
  assert.match(saveImage(dir, Buffer.from('89504e470d0a1a0a', 'hex')), /^\/board-img\/\w+\.png$/);
  assert.equal(saveImage(dir, Buffer.from('<svg onload=alert(1)>')), null);
  rmSync(dir, { recursive: true });
});

const fakeSocket = (hub) => {
  const socket = new EventEmitter();
  Object.assign(socket, { readyState: 1, got: [], send(data) { this.got.push(JSON.parse(data)); }, close() {} });
  hub.attach(socket, '10.0.0.9');
  socket.say = (msg) => socket.emit('message', Buffer.from(JSON.stringify(msg)), false);
  socket.op = (op) => socket.say({ t: 'board', op });
  socket.last = (t) => socket.got.findLast((m) => m.t === t);
  return socket;
};

test('board: an exercise answered at the board is graded, recorded and saved', () => {
  const exercise = { id: 'ex-1', type: 'exercise', kind: 'gap', title: 'Be', items: [{ n: 1, prompt: 'I ___ Ana.', answers: ['am'] }, { n: 2, prompt: 'He ___ here.', answers: ['is'] }] };
  const unit = { course: 'course1', level: 'A1', sections: [exercise] };
  const content = { get: () => unit, index: () => ({ courses: [], exams: [] }) };
  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-board-'));
  const storage = new Storage(dir);
  const key = 'k'.repeat(20);
  const hub = new Hub({ content, storage, hostKey: key, urlsFor: () => [] });
  const host = fakeSocket(hub);
  host.say({ t: 'hello', role: 'host', clientId: 'h', hostKey: key });
  host.say({ t: 'createClass', ref: 'course1/a1/a1-01' });
  const student = fakeSocket(hub);
  student.say({ t: 'hello', role: 'student', clientId: 's', name: 'Ana', code: hub.room.code });
  const ana = student.last('welcome').you.id;
  assert.equal(student.last('welcome').board, null, 'hidden board is not sent');

  host.op({ type: 'exercise', sectionId: 'ex-1' });
  const page = student.last('board').board.pages[0];
  assert.equal(page.exercise.items[0].answers, undefined, 'no answer keys on student screens');
  student.op({ type: 'answer', pageId: page.id, n: 1, value: 'am' });
  assert.deepEqual(hub.room.board.pages[0].exercise.answers, {}, 'not at the board yet');
  host.op({ type: 'writer', id: ana });
  assert.equal(hub.room.participants.get(ana).hasFloor, true);
  student.op({ type: 'answer', pageId: page.id, n: 1, value: 'am' });
  student.op({ type: 'answer', pageId: page.id, n: 2, value: 'are' });
  assert.equal(host.last('boardOp').op.value, 'are');
  student.op({ type: 'check', pageId: page.id });
  assert.deepEqual(hub.room.board.pages[0].exercise.marks, {}, 'only the teacher checks');
  host.op({ type: 'check', pageId: page.id });
  assert.deepEqual(student.last('board').board.pages[0].exercise.marks, { 1: 'correct', 2: 'wrong' });
  const sheet = host.last('results').sheet;
  assert.equal(sheet.students[ana]['ex-1'].items[1].status, 'correct');
  host.op({ type: 'writer', id: null });
  assert.equal(hub.room.participants.get(ana).hasFloor, false);

  storage.flushBoard();
  const again = new Storage(dir).loadBoard('course1/a1/a1-01');
  assert.deepEqual([again.shown, again.writer, again.pages[0].exercise.answers[1]], [false, null, 'am']);
  storage.flush();
  rmSync(dir, { recursive: true, force: true });
});
