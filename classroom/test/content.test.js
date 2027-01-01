import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ContentStore, stripForStudent, findExercise, mergeUnit, SAMPLE_REF } from '../server/content.js';

const fixtures = path.join(import.meta.dirname, 'fixtures', 'content');
const real = path.join(import.meta.dirname, '..', 'content');
const store = new ContentStore(fixtures);

test('index lists courses, levels, units and exams', () => {
  const index = store.index();
  assert.deepEqual(index.courses[0].levels[0].units.map((u) => [u.ref, u.title]), [
    ['course1/a1/a1-01', 'Fixture unit'], ['course1/a1/a1-02', 'Unit 2'],
  ]);
  assert.deepEqual(index.exams.map((e) => e.ref), ['exams/a1-progress', 'exams/b1-progress']);
  assert.deepEqual(store.get('exams/b1-progress').parts.map((p) => p.id), ['part-1', 'part-2', 'part-3', 'part-4', 'part-5', 'part-6']);
});

test('real-life sections are merged into the unit, or used alone', () => {
  const full = store.get('course1/a1/a1-01');
  assert.deepEqual(full.sections.map((s) => s.id), ['ex-1', 'reading-1', 'listening-1', 'writing-1', 'dialogue-1', 'roleplay-1', 'homework-1']);
  const partial = store.get('course1/a1/a1-02');
  assert.deepEqual([partial.level, partial.number, partial.title, partial.course], ['A1', 2, 'Unit 2', 'course1']);
  assert.equal(findExercise(full, 'reading-1-q').kind, 'truefalse');
});

test('unknown or unsafe refs return nothing', () => {
  assert.equal(store.get('../../package'), null);
  assert.equal(store.get('course1/a1/a9-99'), null);
});

test('students never receive host-only fields', () => {
  for (const ref of ['course1/a1/a1-01', 'exams/a1-progress']) {
    const json = JSON.stringify(stripForStudent(store.get(ref)));
    assert.doesNotMatch(json, /SECRET|"answers"|"model"|"teacher":|"secret"|"script"/);
  }
});

test('reveals add only what was revealed', () => {
  const unit = store.get('course1/a1/a1-01');
  const answers = JSON.stringify(stripForStudent(unit, { answers: true }));
  assert.match(answers, /"answers"/);
  assert.match(answers, /SECRET-MODEL-TEXT/);
  assert.doesNotMatch(answers, /SECRET-TEACHER|SECRET-CARD|SECRET-LISTENING/);
  assert.match(JSON.stringify(stripForStudent(unit, { script: true })), /SECRET-LISTENING-SCRIPT/);
  assert.match(JSON.stringify(unit), /SECRET-CARD/, 'stripping returns a copy');
});

test('the sample unit only shows while there is no real content', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'se-content-'));
  mkdirSync(path.join(dir, '_sample'), { recursive: true });
  copyFileSync(path.join(real, '_sample', 'sample-unit.json'), path.join(dir, '_sample', 'sample-unit.json'));
  const s = new ContentStore(dir);
  assert.equal(s.index().courses[0].levels[0].units[0].ref, SAMPLE_REF);
  mkdirSync(path.join(dir, 'course1', 'a1'), { recursive: true });
  writeFileSync(path.join(dir, 'course1', 'a1', 'a1-01.reallife.json'), '{"id":"a1-01","sections":[]}');
  writeFileSync(path.join(dir, 'course1', 'a1', 'a1-02.json'), '{ broken');
  assert.deepEqual(s.index().courses[0].levels[0].units.map((u) => u.ref), ['course1/a1/a1-01']);
});

test('every real content file loads and strips cleanly', () => {
  const s = new ContentStore(real);
  const index = s.index();
  const refs = [...index.courses.flatMap((c) => c.levels.flatMap((l) => l.units.map((u) => u.ref))), ...index.exams.map((e) => e.ref)];
  assert.equal(refs.length, s.scan().size, 'no file is skipped');
  for (const ref of refs) assert.doesNotMatch(JSON.stringify(stripForStudent(s.get(ref))), /"answers"|"model"|"teacher":|"secret"|"script"/, ref);
});

test('a full unit keeps its own dialogue and role-play', () => {
  const merged = mergeUnit(
    { sections: [{ id: 'd', type: 'dialogue' }, { id: 'homework-1', type: 'homework' }] },
    { sections: [{ id: 'dialogue-1', type: 'dialogue' }, { id: 'roleplay-1', type: 'roleplay' }] },
  );
  assert.deepEqual(merged.sections.map((s) => s.id), ['d', 'roleplay-1', 'homework-1']);
});
