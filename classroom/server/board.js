// Whiteboard: validation, permissions, exercises and images. Mixed into the Hub.
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { applyOp, boardView, currentPage, exercisePages, newBoard, newPage, LIMITS } from '../public/shared/board-state.js';
import { gradeItem } from './grading.js';
import { exercisesOf, stripForStudent } from './content.js';

const isNum = (v) => Number.isFinite(v);
const isId = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
const isText = (v, max) => typeof v === 'string' && v.length <= max;
const unit = (v) => isNum(v) && v >= -0.5 && v <= 1.5;
const point = (v) => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(unit);
const points = (v) => Array.isArray(v) && v.length >= 1 && v.length <= 200 && v.every(point);
const color = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const size = (v) => isNum(v) && v > 0 && v <= 0.2;
const box = (v) => unit(v.x) && unit(v.y) && isNum(v.w) && v.w > 0.01 && v.w <= 1.5 && isNum(v.h) && v.h > 0.01 && v.h <= 1.5;
const imageSrc = (v) => typeof v === 'string' && /^\/board-img\/[\w-]+\.(png|jpg|webp|gif)$/.test(v);

/** A clean copy of a drawable item (unknown fields are dropped), or null. */
export function cleanItem(item) {
  if (!item || typeof item !== 'object' || !isId(item.id)) return null;
  const { id, kind } = item;
  if (kind === 'image') {
    return imageSrc(item.src) && box(item) ? { id, kind, src: item.src, x: item.x, y: item.y, w: item.w, h: item.h } : null;
  }
  if (!color(item.color) || !size(item.size)) return null;
  const base = { id, kind, color: item.color, size: item.size };
  if (['pen', 'highlighter', 'eraser'].includes(kind)) return points(item.points) ? { ...base, points: item.points } : null;
  if (['line', 'arrow', 'rect', 'ellipse'].includes(kind)) return point(item.a) && point(item.b) ? { ...base, a: item.a, b: item.b } : null;
  if (kind === 'text') {
    return unit(item.x) && unit(item.y) && isText(item.text, 300) && item.text.trim() ? { ...base, x: item.x, y: item.y, text: item.text } : null;
  }
  return null;
}

const CHECKS = {
  add: (o) => { const item = cleanItem(o.item); return item && isId(o.pageId) && { pageId: o.pageId, item }; },
  points: (o) => isId(o.pageId) && isId(o.id) && points(o.points) && { pageId: o.pageId, id: o.id, points: o.points },
  shape: (o) => isId(o.pageId) && isId(o.id) && point(o.b) && { pageId: o.pageId, id: o.id, b: o.b },
  move: (o) => isId(o.pageId) && isId(o.id) && box(o) && { pageId: o.pageId, id: o.id, x: o.x, y: o.y, w: o.w, h: o.h },
  remove: (o) => isId(o.pageId) && isId(o.id) && { pageId: o.pageId, id: o.id },
  undo: (o) => isId(o.pageId) && { pageId: o.pageId },
  redo: (o) => isId(o.pageId) && { pageId: o.pageId },
  clear: (o) => isId(o.pageId) && { pageId: o.pageId },
  answer: (o) => isId(o.pageId) && (isText(o.n, 20) || isNum(o.n))
    && (isText(o.value, 500) || (Array.isArray(o.value) && o.value.length <= 20 && o.value.every((x) => isText(x, 200))))
    && { pageId: o.pageId, n: o.n, value: o.value },
  addPage: () => ({}),
  page: (o) => Number.isInteger(o.index) && o.index >= 0 && o.index < LIMITS.pages && { index: o.index },
  reset: () => ({}),
  show: (o) => typeof o.on === 'boolean' && { on: o.on },
  writer: (o) => (o.id === null || isId(o.id)) && { id: o.id, floor: o.floor !== false },
  exercise: (o) => isText(o.sectionId, 60) && { sectionId: o.sectionId },
  check: (o) => isId(o.pageId) && { pageId: o.pageId },
};

/** What a student who is at the board may do; everything else is the teacher's. */
export const WRITER_OPS = ['add', 'points', 'shape', 'undo', 'redo', 'answer'];
/** Sent as small changes; the sender has already drawn them. */
const STREAMED = ['add', 'points', 'shape', 'move', 'answer'];

export function cleanOp(op) {
  if (!op || typeof op !== 'object' || !Object.hasOwn(CHECKS, op.type)) return null;
  const clean = CHECKS[op.type](op);
  return clean ? { type: op.type, ...clean } : null;
}

export function mayDo(board, op, id) {
  if (id === 'host') return true;
  if (!board.shown || board.writer !== id || !WRITER_OPS.includes(op.type)) return false;
  // Students draw and write; pictures are the teacher's, and only the page on screen can change.
  return op.pageId === currentPage(board).id && op.item?.kind !== 'image';
}

const IMAGE_TYPES = [
  ['png', (b) => b.subarray(0, 4).toString('hex') === '89504e47'],
  ['jpg', (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff'],
  ['gif', (b) => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
];
const MAX_IMAGES = 500;

/** Save an uploaded picture. The type comes from its bytes, never from the sender. */
export function saveImage(dir, bytes) {
  const type = Buffer.isBuffer(bytes) && IMAGE_TYPES.find(([, is]) => is(bytes));
  if (!type) return null;
  mkdirSync(dir, { recursive: true });
  if (readdirSync(dir).length >= MAX_IMAGES) return null;
  const name = `${randomBytes(12).toString('hex')}.${type[0]}`;
  writeFileSync(path.join(dir, name), bytes);
  return `/board-img/${name}`;
}

export const boardHandlers = {
  /** null for students while the board is not on their screens. */
  boardFor(role) {
    const board = this.room?.board;
    return board && (role === 'host' || board.shown) ? boardView(board) : null;
  },

  sendBoard() {
    this.each(() => true, (socket, c) => this.send(socket, 'board', { board: this.boardFor(c.role) }));
  },

  /** Take the board back from its student (and the floor, if it came with the board). */
  boardRelease() {
    const board = this.room.board;
    if (board.writer && this.room.boardFloor) this.room.setFloor(board.writer, false);
    board.writer = null;
    this.room.boardFloor = false;
  },

  on_board(msg, client, socket) {
    const room = this.room;
    const board = room.board;
    const op = cleanOp(msg.op);
    if (!op || !mayDo(board, op, client.id)) return;
    const reject = (message) => this.send(socket, 'toast', { message });

    if (op.type === 'show') {
      board.shown = op.on;
      if (!op.on) this.boardRelease();
    } else if (op.type === 'writer') {
      if (op.id && !room.student(op.id)) return;
      this.boardRelease();
      if (op.id) {
        board.writer = op.id;
        board.shown = true;
        room.setHand(op.id, false);
        if (op.floor) {
          room.boardFloor = !room.participants.get(op.id).hasFloor;
          room.setFloor(op.id, true);
        }
        this.toStudent(op.id, 'toast', { message: 'You are at the board!' });
      }
    } else if (op.type === 'exercise') {
      if (!this.boardExercise(op.sectionId)) return reject('That exercise can’t go on the board (not during a test).');
    } else if (op.type === 'check') {
      if (!this.boardCheck(op.pageId)) return;
    } else if (op.type === 'reset') {
      Object.assign(board, { ...newBoard(), shown: board.shown, writer: board.writer });
    } else if (!applyOp(board, op, client.id)) return;

    this.storage.scheduleBoard(room);
    if (STREAMED.includes(op.type)) {
      this.each((c) => c !== client && (c.role === 'host' || board.shown), (s) => this.send(s, 'boardOp', { op, by: client.id }));
    } else {
      this.sendBoard();
      if (op.type === 'writer' || op.type === 'show') this.broadcastState();
    }
  },

  /** Put an exercise on new board pages (or an empty current page). */
  boardExercise(sectionId) {
    const room = this.room;
    const full = this.content.get(room.ref);
    if (!full || full.type === 'exam' || room.activity?.kind === 'exam') return false;
    const found = exercisesOf(full, sectionId)[0]?.exercise;
    if (!found?.items?.length) return false;
    const exercise = stripForStudent(found);
    const board = room.board;
    const groups = exercisePages(exercise);
    const reuse = !currentPage(board).items.length && !currentPage(board).exercise;
    if (board.pages.length + groups.length - (reuse ? 1 : 0) > LIMITS.pages) return false;
    let first = null;
    let at = board.page + (reuse ? 0 : 1);
    groups.forEach((items, i) => {
      const page = reuse && i === 0 ? currentPage(board) : newPage(`p${board.nextPage++}`);
      if (!(reuse && i === 0)) board.pages.splice(at, 0, page);
      first ??= at;
      at += 1;
      page.exercise = {
        ref: room.ref, sectionId, id: exercise.id, kind: exercise.kind || 'gap', title: exercise.title || '',
        bank: exercise.bank || [], text: exercise.text || '', items, answers: {}, marks: {},
      };
    });
    board.page = first;
    board.shown = true;
    return true;
  },

  /** Grade what is written in the gaps; the student at the board gets it in Live results. */
  boardCheck(pageId) {
    const room = this.room;
    const page = room.board.pages.find((p) => p.id === pageId);
    const shown = page?.exercise;
    const full = shown && this.content.get(shown.ref);
    const exercise = full && exercisesOf(full, shown.sectionId)[0]?.exercise;
    if (!exercise) return false;
    const typed = exercise.items.filter((i) => shown.items.some((x) => x.n === i.n) && [shown.answers[i.n]].flat().some(Boolean));
    if (!typed.length) return false;
    for (const item of typed) shown.marks[item.n] = gradeItem(item, shown.answers[item.n], exercise).status;
    const studentId = room.board.writer;
    if (studentId) {
      const activityId = `board:${shown.ref}#${shown.id}`;
      room.sheet({ activityId, ref: shown.ref, kind: 'board', title: `Board · ${shown.title || shown.id}`, exercises: [{ exercise }] });
      const answers = Object.fromEntries(typed.map((i) => [i.n, shown.answers[i.n]]));
      const record = room.record(activityId, studentId, exercise.id);
      record.final = false; // the board can be corrected and checked again
      room.submit({ studentId, activityId, exercise, answers, final: false });
      this.publishSheet(activityId);
    }
    return true;
  },
};
