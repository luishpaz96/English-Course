// Class results persisted as JSON in data/ (SPEC §13).
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';

const readJson = (file, fallback) => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
};

function writeJson(file, data) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

const today = () => {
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
        for (const [sectionId, record] of Object.entries(sections)) activity.sections[sectionId] = record.items;
        activity.scores = result.scores[studentId] || {};
        students[name] = { lastClass: date, lastUnit: unit };
      }
    }
    for (const [file, doc] of files) writeJson(file, doc);
    if (files.size) writeJson(path.join(this.dataDir, 'students.json'), students);
  }
}
