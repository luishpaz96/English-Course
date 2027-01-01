// Start screen: course → level → unit cards, with the tests of that level in their own group.
import { h, fill } from '../shared/dom.js';
import { state } from './state.js';

const courseName = { course1: 'Course 1 · A1–B2', advanced: 'Advanced · C1–C2' };

export function renderPicker(root, onStart) {
  const { courses, exams } = state.index;
  const examCourse = (e) => e.course;
  const ids = [...new Set([...courses.map((c) => c.id), ...exams.map(examCourse)])];
  const levelsOf = (id) => [...new Set([
    ...(courses.find((c) => c.id === id)?.levels.map((l) => l.level) || []),
    ...exams.filter((e) => examCourse(e) === id).map((e) => e.level),
  ])].sort();

  const last = localStorage.getItem('se.lastUnit');
  const unitsIn = (c) => c.levels.flatMap((l) => l.units.map((u) => ({ ...u, course: c.id, level: l.level })));
  const remembered = [...courses.flatMap(unitsIn), ...exams].find((u) => u.ref === last);
  const choice = { course: remembered?.course || ids[0], level: remembered?.level, ref: remembered?.ref || null, title: remembered?.title || '' };

  const body = h('div', {});
  const tabs = (label, items, current, pick) => h('div', { class: 'picktabs', role: 'group', 'aria-label': label },
    items.map(([value, text]) => h('button', {
      type: 'button', class: 'btn', 'aria-pressed': String(value === current), onclick: () => { pick(value); draw(); },
    }, text)));

  const card = (ref, eyebrow, title, subtitle) => h('button', {
    type: 'button', class: 'unitcard', 'aria-pressed': String(choice.ref === ref), dataset: { ref },
    onclick: () => { Object.assign(choice, { ref, title }); draw(); },
  }, h('span', { class: 'eyebrow' }, eyebrow), h('strong', {}, title), subtitle ? h('span', { class: 'muted' }, subtitle) : null);

  function draw() {
    const levels = levelsOf(choice.course);
    if (!levels.includes(choice.level)) choice.level = levels[0];
    document.body.dataset.level = choice.level || '';
    const units = courses.find((c) => c.id === choice.course)?.levels.find((l) => l.level === choice.level)?.units || [];
    const tests = exams.filter((e) => examCourse(e) === choice.course && e.level === choice.level);
    const selected = body.querySelector(':focus')?.dataset.ref;
    fill(body,
      tabs('Course', ids.map((id) => [id, courseName[id] || id]), choice.course, (v) => { choice.course = v; }),
      tabs('Level', levels.map((l) => [l, l]), choice.level, (v) => { choice.level = v; }),
      units.length ? h('div', { class: 'unitgrid' }, units.map((u) => card(u.ref, `Unit ${u.number}`, u.title, u.subtitle))) : null,
      tests.length ? [h('h2', {}, 'Tests'), h('div', { class: 'unitgrid' }, tests.map((e) => card(e.ref, `${e.level} test`, e.title)))] : null,
      h('div', { class: 'startbar' },
        h('span', {}, choice.ref ? `Selected: ${choice.title}` : 'Choose a unit or a test'),
        h('button', {
          type: 'button', class: 'btn primary', disabled: !choice.ref,
          onclick: () => { localStorage.setItem('se.lastUnit', choice.ref); onStart(choice.ref); },
        }, 'Start class')));
    if (selected) body.querySelector(`[data-ref="${selected}"]`)?.focus();
  }

  fill(root, h('main', { class: 'start' },
    h('p', { class: 'eyebrow' }, 'Saturday English · Teacher'),
    h('h1', {}, 'Start a class'),
    ids.length ? body : h('p', { class: 'card' }, 'No course content found yet. Add files to classroom/content and reload.')));
  if (ids.length) draw();
}
