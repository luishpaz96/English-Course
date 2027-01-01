// The three student tabs.
import { h, allUnits, unitLabel } from '../shared/dom.js';
import { md } from '../shared/markdown.js';
import { renderExercise, MARKS } from '../shared/exercise.js';
import { renderSection, renderSectionBody, sectionTitle, SECTION_LABELS } from '../shared/sections.js';
import { renderPractice } from '../shared/practice.js';
import { renderPronunciation } from '../shared/pron-view.js';
import { tally } from '../shared/grading.js';
import { state, key, answersFor } from './state.js';

const drafts = new Map(); // exercise id -> timeout

/** An exercise the student can answer. `live` activities send drafts for the teacher's grid. */
function answerable(exercise, activityId, { live = false, exam = false, revealed = false, closed = false } = {}) {
  const k = key(activityId, exercise.id);
  const result = state.results.get(k);
  const values = answersFor(activityId, exercise.id);
  const selfStudy = activityId.startsWith('self:');
  const locked = revealed || closed || Boolean(result?.final && !selfStudy);
  const payload = (final) => ({ activityId, sectionId: exercise.id, answers: clean(values), final });
  const el = renderExercise(exercise, {
    values,
    locked,
    // Revealed answers also show under items the student left empty.
    result: result || (revealed ? { items: {} } : null),
    key: revealed,
    submitLabel: exam ? 'Submit this part' : selfStudy && result?.final ? 'Check again' : 'Check my answers',
    onSubmit: () => {
      clearTimeout(drafts.get(k));
      state.send('answer', payload(true));
    },
    onChange: () => {
      if (!live) return;
      clearTimeout(drafts.get(k));
      drafts.set(k, setTimeout(() => state.send('answer', payload(false)), 600));
    },
  });
  if (selfStudy && result?.final) {
    el.querySelector('.actions').append(h('button', {
      type: 'button', class: 'btn',
      onclick: () => { state.results.delete(k); state.answers.delete(k); state.render(); },
    }, 'Try again'));
  }
  return el;
}

const clean = (values) => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== null));

const examExercises = (exam) => exam.parts.flatMap((p) => p.sections.map((s) => (s.type === 'exercise' ? s : s.questions)).filter(Boolean));

const autoSubmitted = new Set();

/** When the exam timer reaches zero, send whatever has been written. */
export function autoSubmit() {
  const a = state.activity;
  if (!a?.exam || autoSubmitted.has(a.id) || a.revealed.answers) return;
  autoSubmitted.add(a.id);
  for (const exercise of examExercises(a.exam)) {
    if (state.results.get(key(a.id, exercise.id))?.final) continue;
    clearTimeout(drafts.get(key(a.id, exercise.id)));
    state.send('answer', { activityId: a.id, sectionId: exercise.id, answers: clean(answersFor(a.id, exercise.id)), final: true });
  }
}

let examPart = { id: null, index: 0 };

function examView(activity) {
  const exam = activity.exam;
  if (examPart.id !== activity.id) examPart = { id: activity.id, index: 0 };
  const part = exam.parts[examPart.index];
  const closed = Boolean(activity.endsAt && Date.now() + state.clockSkew > activity.endsAt);
  const ctx = {
    exercise: (e) => answerable(e, activity.id, { live: true, exam: true, revealed: activity.revealed.answers, closed }),
  };
  return [
    h('h1', {}, exam.title),
    exam.instructions ? h('div', { class: 'card' }, md(exam.instructions)) : null,
    h('nav', { class: 'choices', 'aria-label': 'Exam parts' }, exam.parts.map((p, i) => h('button', {
      type: 'button', class: 'choice', 'aria-pressed': String(i === examPart.index),
      onclick: () => { examPart.index = i; state.render(); },
    }, p.title))),
    h('h2', {}, `${part.title}${part.points ? ` · ${part.points} points` : ''}`),
    part.script ? h('div', { class: 'card' }, md(part.script)) : null,
    part.sections.map((s) => h('article', { class: 'card' },
      s.title && s.type !== 'exercise' ? h('h3', {}, s.title) : null,
      renderSectionBody(s, ctx))),
  ];
}

export function nowView() {
  const pronunciation = { results: state.pron, recognizer: state.recognizer, send: state.send };
  if (state.breakoutActivity) return renderPractice(state.breakoutActivity, pronunciation);
  const a = state.activity;
  if (a?.kind === 'pronunciation') return renderPronunciation({ ...pronunciation, activityId: a.id, title: a.title, items: a.items || [] });
  if (!a || (!a.section && !a.exam && a.kind !== 'blank')) {
    return h('div', { class: 'waiting' }, h('p', { class: 'big', 'aria-hidden': 'true' }, '☕'),
      h('h2', {}, 'Waiting for your teacher…'), h('p', { class: 'muted' }, 'You can look around in the Library meanwhile.'));
  }
  if (a.kind === 'blank') {
    return h('div', { class: 'waiting' }, h('p', { class: 'big', 'aria-hidden': 'true' }, '👀'), h('h2', {}, 'Look at the teacher'));
  }
  const timer = a.endsAt ? h('div', { class: 'timer', role: 'timer' }, '') : null;
  if (a.exam) return [timer, examView(a)];
  const ctx = {
    exercise: (e) => (a.kind === 'exercise'
      ? answerable(e, a.id, { live: true, revealed: a.revealed.answers })
      : renderExercise(e, { readOnly: true })),
  };
  // In exercise mode a reading keeps its text above the questions.
  return [timer, renderSection(a.section, ctx)];
}

export function libraryView() {
  const units = allUnits(state.index);
  if (!units.length) return h('p', { class: 'muted' }, 'The library opens when your class has a unit.');
  const lesson = state.lesson;
  if (!lesson) {
    return [h('h1', {}, 'Library'), h('ul', { class: 'unitlist' }, units.map((u) => h('li', {}, h('button', {
      type: 'button', class: `btn${u.ref === state.content?.ref ? ' primary' : ''}`,
      onclick: () => state.send('open', { ref: u.ref }),
    }, unitLabel(u), u.ref === state.content?.ref ? ' · today' : ''))))];
  }
  const ctx = { exercise: (e) => answerable(e, `self:${lesson.ref}`) };
  return [
    h('button', { type: 'button', class: 'btn', onclick: () => { state.lesson = null; state.render(); } }, '← All units'),
    h('h1', {}, unitLabel(lesson)),
    lesson.goals?.length ? h('div', { class: 'card' }, h('h3', {}, 'Goals'), h('ul', {}, lesson.goals.map((g) => h('li', {}, g)))) : null,
    lesson.sections.map((s) => {
      // Bodies are drawn when opened, so a long unit stays quick on a phone.
      const details = h('details', { class: 'card', dataset: { section: s.id } }, h('summary', {}, h('span', { class: 'eyebrow' }, SECTION_LABELS[s.type] || s.type), h('br'), sectionTitle(s)));
      const draw = () => {
        if (details.open && details.children.length === 1) details.append(h('div', {}, renderSectionBody(s, ctx)));
      };
      details.addEventListener('toggle', () => {
        details.open ? openSections.add(`${lesson.ref}#${s.id}`) : openSections.delete(`${lesson.ref}#${s.id}`);
        draw();
      });
      details.open = openSections.has(`${lesson.ref}#${s.id}`);
      draw();
      return details;
    }),
  ];
}

const openSections = new Set();

export function resultsView() {
  const rows = [...state.results.values()];
  const spoken = new Map();
  for (const [k, r] of state.pron) {
    const id = k.split('|')[0];
    spoken.set(id, [...(spoken.get(id) || []), r.best]);
  }
  const speaking = [...spoken].map(([id, best]) => h('div', { class: 'card' },
    h('strong', {}, state.pronTitles.get(id) || 'Pronunciation practice'),
    h('p', { class: 'muted' }, `${best.length} sentences practised · average best score ${Math.round(best.reduce((a, b) => a + b, 0) / best.length)}`)));
  if (!rows.length && !speaking.length) return [h('h1', {}, 'My results'), h('p', { class: 'muted' }, 'Your scores from this class will appear here.')];
  return [h('h1', {}, 'My results'), speaking, rows.map((r) => {
    const t = tally(Object.values(r.items));
    return h('div', { class: 'card' },
      h('strong', {}, r.title || 'Exercise'),
      h('div', { class: 'feedback' }, r.marked
        ? Object.entries(MARKS).filter(([status]) => t[status]).map(([status, [symbol, label]]) => h('span', { class: `mark ${status}` }, `${symbol} ${t[status]} ${label.toLowerCase()}`))
        : h('span', { class: 'muted' }, r.final ? 'Sent to your teacher' : 'In progress')));
  })];
}
