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

const playForAll = (what) => state.send('media', { kind: 'audio', op: 'play', ref: state.content.ref, at: 0, ...what });

const share = (url, title) => state.send('media', { kind: 'video', op: 'share', url, title });

/** A link box; `title` travels with the shared link. */
function shareForm(title, label = 'Paste a video or web link') {
  const input = h('input', { type: 'text', inputmode: 'url', placeholder: label, 'aria-label': title ? `Link for ${title}` : label });
  return h('form', {
    class: 'shareform',
    onsubmit: (e) => {
      e.preventDefault();
      if (input.value.trim()) share(input.value.trim(), title);
      input.value = '';
    },
  }, input, h('button', { type: 'submit', class: 'btn small' }, 'Share'));
}

function mediaControls(section) {
  return h('ul', { class: 'shareitems' }, (section.items || []).map((item) => {
    const title = item.title || item.query || '';
    let control = null;
    if (/^https?:\/\//i.test(item.url || '')) control = button('Share with students', () => share(item.url, title));
    else if (item.query || item.kind === 'yt') {
      control = [h('a', {
        class: 'btn small', target: '_blank', rel: 'noopener noreferrer',
        href: `https://www.youtube.com/results?search_query=${encodeURIComponent(item.query || item.title)}`,
      }, 'Search on YouTube'), shareForm(title, 'Paste the video link')];
    }
    return control ? h('li', {}, h('strong', {}, title), h('div', { class: 'actions' }, control)) : null;
  }));
}

/** Sharing and practice that are not tied to a section of the book. */
function extraTools() {
  const sentences = h('textarea', { rows: 3, 'aria-label': 'Your own sentences', placeholder: 'One sentence per line…' });
  return h('div', { class: 'card', id: 'extratools' },
    h('p', { class: 'eyebrow' }, 'Your own material'),
    h('h3', {}, 'Share a link'),
    shareForm(''),
    h('h3', {}, 'Pronunciation practice'),
    sentences,
    h('div', { class: 'actions' }, button('Send sentences', () => {
      const list = sentences.value.split('\n').map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, 30);
      if (list.length) push({ kind: 'pronunciation', sentences: list });
    })));
}

function sectionCard(s) {
  const exercise = s.type === 'exercise' ? s : s.questions;
  return h('article', { class: 'card lesson-card', dataset: { section: s.id } },
    h('p', { class: 'eyebrow' }, SECTION_LABELS[s.type] || s.type),
    h('h3', {}, md(sectionTitle(s), { inline: true })),
    h('div', { class: 'actions' },
      button('Push to students', () => push({ kind: 'section', sectionId: s.id })),
      exercise ? button('Start exercise', () => push({ kind: 'exercise', sectionId: s.id }), 'primary') : null,
      exercise && state.content.type !== 'exam' ? button('Put on the board', () => {
        state.send('board', { op: { type: 'exercise', sectionId: s.id } });
        state.openBoard();
      }) : null,
      ['dialogue', 'vocab', 'pron'].includes(s.type) ? button('Pronunciation practice', () => push({ kind: 'pronunciation', sectionId: s.id })) : null,
      s.audio ? button('Play audio for everyone', () => playForAll({ sectionId: s.id })) : null),
    s.type === 'media' ? mediaControls(s) : null,
    preview('Preview (with answers)', () => renderSectionBody(s)));
}

function examCards(exam) {
  // "90 minutes", "1 hour 30 minutes", "2 h"
  const time = String(exam.time || '');
  const hours = Number(/(\d+)\s*h/i.exec(time)?.[1]) || 0;
  const suggested = hours * 60 + (Number(/(\d+)\s*(?:min|$)/i.exec(time)?.[1]) || 0);
  const minutes = h('input', { type: 'text', inputmode: 'numeric', value: suggested || '', size: 4 });
  return [
    h('h2', {}, exam.title),
    h('p', { class: 'muted' }, [exam.covers, exam.time].filter(Boolean).join(' · ')),
    h('div', { class: 'card lesson-card', dataset: { section: 'exam' } },
      h('label', {}, 'Timer in minutes (empty = no timer) ', minutes),
      h('div', { class: 'actions' }, button('Start exam for students', () => push({ kind: 'exam', timerMinutes: Number(minutes.value) || 0 }), 'primary'))),
    exam.parts.map((part, i) => h('article', { class: 'card' },
      h('h3', {}, `${part.title}${part.points ? ` · ${part.points} points` : ''}`),
      part.audio ? h('div', { class: 'actions' }, button('Play audio for everyone', () => playForAll({ part: i }))) : null,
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
    extraTools(),
  ]);
  markLive(el);
}
