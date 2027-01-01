// Class results persisted as JSON in data/ (SPEC §13).
import { mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { resultsCsv } from './export.js';

const readJson = (file, fallback) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
};

function writeJson(file, data) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

export const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export class Storage {
  constructor(dataDir, delay = 400) {
    this.dataDir = dataDir;
    this.delay = delay;
    this.pending = null;
    this.timer = null;
  }

  scheduleSave(room) {
    if (this.pending && this.pending !== room) this.flush();
    this.pending = room;
    this.timer ??= setTimeout(() => this.flush(), this.delay);
  }

  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const room = this.pending;
    this.pending = null;
    if (!room) return;
    try { this.save(room); } catch (err) { console.warn(`[storage] could not save results: ${err.message}`); }
  }

  boardFile(ref) { return path.join(this.dataDir, 'board', `${ref.replace(/[^\w-]+/g, '_')}.json`); }

  /** The whiteboard is kept per unit, so it is still there after a restart. */
  scheduleBoard(room) {
    if (this.board && this.board !== room) this.flushBoard();
    this.board = room;
    this.boardTimer ??= setTimeout(() => this.flushBoard(), 1000);
  }

  flushBoard() {
    clearTimeout(this.boardTimer);
    this.boardTimer = null;
    const room = this.board;
    this.board = null;
    if (!room) return;
    try { writeJson(this.boardFile(room.ref), room.board); } catch (err) { console.warn(`[storage] could not save the board: ${err.message}`); }
  }

  loadBoard(ref) {
    const board = readJson(this.boardFile(ref), null);
    return board?.pages?.length ? { ...board, shown: false, writer: null } : null;
  }

  /** Final captions are appended as they arrive, one file per class. */
  transcript(room, entry) {
    const file = path.join(this.dataDir, 'transcripts', `${today()}-${room.code}.txt`);
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      appendFileSync(file, `[${new Date(entry.time).toLocaleTimeString('en-GB')}] ${entry.name}: ${entry.text}\n`);
    } catch (err) { console.warn(`[storage] could not save the transcript: ${err.message}`); }
  }

  exportCsv(room) {
    if (!Object.keys(room.results).length) return;
    const file = path.join(this.dataDir, 'results', `${today()}-class-${room.code}.csv`);
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, resultsCsv(room, today()));
    } catch (err) { console.warn(`[storage] could not save the CSV: ${err.message}`); }
  }

  save(room) {
    const date = today();
    const students = readJson(path.join(this.dataDir, 'students.json'), {});
    const files = new Map();
    for (const result of Object.values(room.results)) {
      const unit = result.ref.split('/').pop().replace(/[^\w-]/g, '_');
      const file = path.join(this.dataDir, 'results', `${date}-${unit}.json`);
      if (!files.has(file)) files.set(file, readJson(file, { date, unit, ref: result.ref, students: {} }));
      const doc = files.get(file);
      for (const [studentId, sections] of Object.entries(result.students)) {
        const name = room.participants.get(studentId)?.name ?? room.formerNames.get(studentId) ?? studentId;
        const entry = (doc.students[name] ??= { activities: {} });
        const activity = (entry.activities[result.activityId] ??= { title: result.title, sections: {}, scores: {} });
        if (result.kind === 'pronunciation') {
          activity.pronunciation = result.items.filter((i) => sections[i.itemId]).map((i) => ({ text: i.text, ...sections[i.itemId] }));
        } else {
          for (const [sectionId, record] of Object.entries(sections)) activity.sections[sectionId] = record.items;
          activity.scores = result.scores[studentId] || {};
        }
        students[name] = { lastClass: date, lastUnit: unit };
      }
    }
    for (const [file, doc] of files) writeJson(file, doc);
    if (files.size) writeJson(path.join(this.dataDir, 'students.json'), students);
  }
}
