// Centre column: the unit (or exam) in book order, with "push" buttons.
import { h, fill, unitLabel } from '../shared/dom.js';
import { md } from '../shared/markdown.js';
import { renderSectionBody, sectionTitle, SECTION_LABELS } from '../shared/sections.js';
import { state } from './state.js';

const push = (activity) => state.send('activity', { activity: { ref: state.content.ref, ...activity } });
const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn small ${cls}`, onclick }, label);

function preview(summary, draw) {
  const details = h('details', {}, h('summary', {}, summary));
  details.addEventListener('toggle', () => {
    if (details.open && details.children.length === 1) details.append(h('div', {}, draw()));
  });
  return details;
}

function sectionCard(s) {
  const exercise = s.type === 'exercise' ? s : s.questions;
  return h('article', { class: 'card lesson-card', dataset: { section: s.id } },
    h('p', { class: 'eyebrow' }, SECTION_LABELS[s.type] || s.type),
    h('h3', {}, md(sectionTitle(s), { inline: true })),
    h('div', { class: 'actions' },
      button('Push to students', () => push({ kind: 'section', sectionId: s.id })),
      exercise ? button('Start exercise', () => push({ kind: 'exercise', sectionId: s.id }), 'primary') : null),
    preview('Preview (with answers)', () => renderSectionBody(s)));
}

function examCards(exam) {
  const suggested = Number(/\d+/.exec(exam.time || '')?.[0]) || 0;
  const minutes = h('input', { type: 'text', inputmode: 'numeric', value: suggested || '', size: 4 });
  return [
    h('h2', {}, exam.title),
    h('p', { class: 'muted' }, [exam.covers, exam.time].filter(Boolean).join(' · ')),
    h('div', { class: 'card lesson-card', dataset: { section: 'exam' } },
      h('label', {}, 'Timer in minutes (empty = no timer) ', minutes),
      h('div', { class: 'actions' }, button('Start exam for students', () => push({ kind: 'exam', timerMinutes: Number(minutes.value) || 0 }), 'primary'))),
    exam.parts.map((part) => h('article', { class: 'card' },
      h('h3', {}, `${part.title}${part.points ? ` · ${part.points} points` : ''}`),
      preview('Preview (with answers)', () => [
        part.script ? h('aside', { class: 'secret' }, h('h4', {}, 'Script (read aloud)'), md(part.script)) : null,
        part.sections.map((s) => renderSectionBody(s)),
      ]))),
  ];
}

export function markLive(el) {
  const live = state.activity?.ref === state.content?.ref ? state.activity?.sectionId || (state.activity?.kind === 'exam' ? 'exam' : null) : null;
  for (const card of el.querySelectorAll('.lesson-card')) card.classList.toggle('live', card.dataset.section === live);
}

/** Units with sessions (A · Learn, B · Understand, C · Use) show one session at a time. */
function sessionsView(content) {
  const cards = content.sections.map(sectionCard);
  if (!content.sessions?.length) return cards;
  const listed = new Set(content.sessions.flatMap((s) => s.sections));
  const groups = content.sessions.map((s) => ({ id: s.id, label: `${s.id} · ${s.title}`, ids: new Set(s.sections) }));
  const rest = content.sections.filter((s) => !listed.has(s.id)).map((s) => s.id);
  if (rest.length) groups.push({ id: '+', label: 'Extra', ids: new Set(rest) });
  groups.push({ id: '*', label: 'All', ids: new Set(content.sections.map((s) => s.id)) });

  const buttons = groups.map((g) => h('button', {
    type: 'button', class: 'btn small', onclick: () => { state.session = g.id; show(); },
  }, g.label));
  const show = () => {
    const current = groups.find((g) => g.id === state.session) || groups[0];
    for (const card of cards) card.hidden = !current.ids.has(card.dataset.section);
    groups.forEach((g, i) => buttons[i].setAttribute('aria-pressed', String(g === current)));
  };
  show();
  return [h('nav', { class: 'sessions', 'aria-label': 'Sessions' }, buttons), cards];
}

export function renderLessonPanel(el) {
  const content = state.content;
  if (!content) return fill(el, h('p', { class: 'muted' }, 'This unit could not be loaded.'));
  fill(el, content.type === 'exam' ? examCards(content) : [
    h('h2', {}, unitLabel(content)),
    content.subtitle ? h('p', { class: 'muted' }, content.subtitle) : null,
    sessionsView(content),
  ]);
  markLive(el);
}
