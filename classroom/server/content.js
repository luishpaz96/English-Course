// Loads course content (docs/CONTENT_SCHEMA.md) and strips host-only fields for students.
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';

const COURSES = [
  { id: 'course1', title: 'Course 1 (A1–B2)' },
  { id: 'advanced', title: 'Advanced course (C1–C2)' },
];
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const SAMPLE_REF = '_sample/sample-unit';

const list = (dir) => {
  try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; }
};

export class ContentStore {
  constructor(dir) {
    this.dir = dir;
    this.cache = new Map(); // file -> { mtime, data }
  }

  read(file) {
    let mtime;
    try { mtime = statSync(file).mtimeMs; } catch { return null; }
    const hit = this.cache.get(file);
    if (hit && hit.mtime === mtime) return hit.data;
    let data = null;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
      console.warn(`[content] skipping ${path.relative(this.dir, file)}: ${err.message}`);
    }
    this.cache.set(file, { mtime, data });
    return data;
  }

  /** ref -> { unit: file?, reallife: file? } for units, ref -> { exam: file } for exams. */
  scan() {
    const refs = new Map();
    for (const course of COURSES) {
      for (const level of list(path.join(this.dir, course.id))) {
        if (!level.isDirectory()) continue;
        const dir = path.join(this.dir, course.id, level.name);
        for (const f of list(dir)) {
          const m = /^([a-z]\d-\d+)(\.reallife)?\.json$/.exec(f.name);
          if (!m) continue;
          const ref = `${course.id}/${level.name}/${m[1]}`;
          const entry = refs.get(ref) || {};
          entry[m[2] ? 'reallife' : 'unit'] = path.join(dir, f.name);
          refs.set(ref, entry);
        }
      }
    }
    for (const f of list(path.join(this.dir, 'exams'))) {
      if (f.name.endsWith('.json')) refs.set(`exams/${f.name.slice(0, -5)}`, { exam: path.join(this.dir, 'exams', f.name) });
    }
    // The development sample only shows up while there is no real unit yet.
    if (![...refs.values()].some((e) => e.unit || e.reallife)) {
      const sample = path.join(this.dir, '_sample', 'sample-unit.json');
      if (this.read(sample)) refs.set(SAMPLE_REF, { unit: sample, sample: true });
    }
    return refs;
  }

  /** Full content (host view) for a ref from the index, or null. */
  get(ref) {
    const entry = this.scan().get(ref);
    if (!entry) return null;
    if (entry.exam) {
      const exam = this.read(entry.exam);
      return exam ? this.attachAudio(normalizeExam(ref, exam)) : null;
    }
    const unit = entry.unit ? this.read(entry.unit) : null;
    const reallife = entry.reallife ? this.read(entry.reallife) : null;
    if (!unit && !reallife) return null;
    return this.attachAudio(normalizeUnit(ref, mergeUnit(unit, reallife), { sample: entry.sample }));
  }

  /** Point sections (and exam scripts) at the generated recordings in content/audio, if they exist. */
  attachAudio(content) {
    const attach = (target, name) => {
      if (target.audio) return;
      const base = path.join(this.dir, 'audio', content.id, name);
      if (!/^[\w-]+$/.test(content.id) || !/^[\w-]+$/.test(name) || !existsSync(`${base}.mp3`)) return;
      target.audio = `/audio/${content.id}/${name}.mp3`;
      const cues = this.read(`${base}.cues.json`);
      if (cues) target.cues = cues;
    };
    if (content.type === 'exam') content.parts.forEach((part) => { if (part.script) attach(part, part.id); });
    else for (const s of content.sections) if (['dialogue', 'listening', 'reading'].includes(s.type)) attach(s, s.id);
    return content;
  }

  index() {
    const courses = COURSES.map((c) => ({ ...c, levels: [] }));
    const exams = [];
    for (const ref of this.scan().keys()) {
      const data = this.get(ref);
      if (!data) continue;
      if (data.type === 'exam') {
        exams.push({ ref, id: data.id, title: data.title, level: data.level, course: data.course });
        continue;
      }
      const course = courses.find((c) => c.id === data.course) || courses[0];
      let level = course.levels.find((l) => l.level === data.level);
      if (!level) course.levels.push((level = { level: data.level, units: [] }));
      level.units.push({ ref, id: data.id, number: data.number, title: data.sample ? `Sample unit` : data.title,
        // A unit that only has its "real life" pages so far is recognised by its dialogue.
        subtitle: data.subtitle || data.sections.find((s) => s.type === 'dialogue')?.title || '' });
    }
    const order = (l) => LEVELS.indexOf(l);
    for (const c of courses) {
      c.levels.sort((a, b) => order(a.level) - order(b.level));
      for (const l of c.levels) l.units.sort((a, b) => a.number - b.number);
    }
    exams.sort((a, b) => order(a.level) - order(b.level) || b.id.localeCompare(a.id));
    return { courses: courses.filter((c) => c.levels.length), exams };
  }
}

/** Put the "real life" sections (dialogue, role-play) into the full unit, or use them alone. */
export function mergeUnit(unit, reallife) {
  if (!reallife) return structuredClone(unit);
  if (!unit) return structuredClone(reallife);
  const out = structuredClone(unit);
  out.sections = out.sections || [];
  // The full unit wins: real-life sections only fill in the types it does not have.
  const present = new Set(out.sections.map((s) => s.type));
  const extra = structuredClone(reallife.sections || []).filter((s) => !present.has(s.type));
  const at = out.sections.findIndex((s) => s.type === 'homework');
  out.sections.splice(at < 0 ? out.sections.length : at, 0, ...extra);
  if (reallife.teacher) out.teacher = { ...reallife.teacher, ...out.teacher };
  return out;
}

function fixItems(exercise) {
  const seen = new Set();
  exercise.items = (exercise.items || []).map((item, i) => {
    let n = item.n ?? i + 1;
    while (seen.has(String(n))) n = Number(n) + 1;
    seen.add(String(n));
    return { ...item, n };
  });
}

function fixSection(section, fallbackId, used) {
  let id = section.id || fallbackId;
  for (let k = 2; used.has(id); k++) id = `${section.id || fallbackId}-${k}`;
  used.add(id);
  section.id = id;
  if (section.type === 'exercise') fixItems(section);
  if (section.questions) {
    const q = section.questions;
    q.type = 'exercise';
    q.title = q.title || 'Questions';
    fixSection(q, `${id}-q`, used);
  }
}

function normalizeUnit(ref, data, { sample } = {}) {
  const [course, level] = ref.split('/');
  const id = data.id || ref.split('/').pop();
  const number = data.number ?? (Number(/-(\d+)$/.exec(id)?.[1]) || 1);
  const used = new Set();
  const sections = (data.sections || []).filter((s) => s && s.type);
  sections.forEach((s, i) => fixSection(s, `${s.type}-${i + 1}`, used));
  return {
    ...data,
    type: 'unit',
    ref,
    id,
    sample: Boolean(sample),
    course: data.course || (sample ? 'course1' : course),
    level: data.level || (sample ? 'A1' : level.toUpperCase()),
    number,
    title: data.title || `Unit ${number}`,
    sections,
  };
}

function normalizeExam(ref, data) {
  const used = new Set();
  const parts = (data.parts || []).map((part, p) => {
    const sections = part.sections || [];
    sections.forEach((s, i) => {
      // Students type their exam writing in the app; the teacher reads and scores it.
      if (s.type === 'writing' && !s.questions) {
        s.questions = { title: 'Your text', kind: 'open', grading: 'teacher', items: [{ n: 1, prompt: '', answers: [] }] };
      }
      fixSection(s, `p${p + 1}-s${i + 1}`, used);
    });
    const partId = /^[\w-]+$/.test(part.id || '') ? part.id : `part-${p + 1}`;
    return { ...part, id: partId, sections };
  });
  const id = data.id || ref.split('/').pop();
  const level = data.level || id.slice(0, 2).toUpperCase();
  return {
    ...data, type: 'exam', ref, id, level,
    course: data.course || (level.startsWith('C') ? 'advanced' : 'course1'),
    title: data.title || id,
    parts,
  };
}

/** Find a gradable exercise (also reading/listening questions and exam sections). */
export function findExercise(content, sectionId) {
  const top = content.type === 'exam' ? content.parts.flatMap((p) => p.sections) : content.sections;
  for (const s of top) {
    const q = s.type === 'exercise' ? s : s.questions;
    if (q && q.id === sectionId) return q;
  }
  return null;
}

/** All gradable exercises inside a section (or a whole exam). */
export function exercisesOf(content, sectionId) {
  if (content.type === 'exam') {
    return content.parts.flatMap((p, part) =>
      p.sections.map((s) => (s.type === 'exercise' ? s : s.questions)).filter(Boolean).map((exercise) => ({ exercise, part })));
  }
  const exercise = findExercise(content, sectionId)
    || content.sections.find((s) => s.id === sectionId)?.questions;
  return exercise ? [{ exercise, part: null }] : [];
}

/**
 * Remove everything students must not see (SPEC §4, CONTENT_SCHEMA §5).
 * Works on a whole unit, an exam or a single section. Returns a copy.
 */
export function stripForStudent(value, { answers = false, script = false } = {}) {
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const out = {};
    // In a test the teacher alone plays the listening recording.
    if (node.type === 'exam' && node.parts) node = { ...node, parts: node.parts.map(({ audio, cues, ...part }) => part) };
    for (const [key, child] of Object.entries(node)) {
      if (key === 'teacher' || key === 'secret' || key === 'keysText') continue;
      if (!answers && (key === 'answers' || key === 'model')) continue;
      if (!script && (key === 'script' || (key === 'body' && node.type === 'listening'))) continue;
      out[key] = walk(child);
    }
    return out;
  };
  return walk(value);
}

// `npm run content:index`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--write-index')) {
  const { contentDir } = loadConfig();
  const index = new ContentStore(contentDir).index();
  writeFileSync(path.join(contentDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`Wrote ${path.join(contentDir, 'index.json')}`);
}
