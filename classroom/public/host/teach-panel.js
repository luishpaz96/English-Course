// Right column: teacher notes and live results.
import { h, fill } from '../shared/dom.js';
import { md } from '../shared/markdown.js';
import { secretCard } from '../shared/sections.js';
import { state } from './state.js';
import { resultsPanel } from './results.js';
import { breakoutsPanel } from './breakouts.js';
import { captionsPanel } from './captions-panel.js';

function notes() {
  const content = state.content;
  const teacher = content?.teacher || {};
  const roleplays = (content?.sections || []).filter((s) => s.type === 'roleplay' && s.secret);
  const out = [];
  const add = (title, body, open = false) => {
    if (body) out.push(h('details', { class: 'card', open }, h('summary', {}, h('strong', {}, title)), body));
  };
  if (content?.goals?.length) add('Goals', h('ul', {}, content.goals.map((g) => h('li', {}, g))), !teacher.prep);
  add('Class prep', teacher.prep && md(teacher.prep), true);
  for (const plan of teacher.plans || []) {
    add(plan.title || 'Lesson plan', h('table', { class: 'plan' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Min'), h('th', {}, 'Activity'), h('th', {}, 'Notes'))),
      h('tbody', {}, (plan.rows || []).map((r) => h('tr', {}, h('td', {}, String(r.min ?? '')), h('td', {}, md(r.activity)), h('td', {}, md(r.notes)))))));
  }
  add('Teacher notes', teacher.notes && md(teacher.notes));
  for (const s of roleplays) add(`Secret card · ${s.title}`, secretCard(s.secret), true);
  add('Answer key', teacher.keysText && md(teacher.keysText));
  return out.length ? out : h('p', { class: 'muted' }, 'There are no teacher notes for this unit yet.');
}

let drawnNotes = null;
// [id, short label, full name]
const TABS = [['notes', 'Notes', 'Teacher notes'], ['results', 'Results', 'Live results'], ['breakouts', 'Rooms', 'Breakout rooms'], ['captions', 'Captions'], ['chat', 'Chat']];
let chatView = null;
export const setChat = (chat) => { chatView = chat; };

export function renderTeachPanel(el, { onlyResults = false } = {}) {
  // The tab bar and one box per tab are built once; only the visible box is redrawn.
  if (!el.firstChild) {
    el.append(
      h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, label, name]) => h('button', {
        type: 'button', class: 'btn small', role: 'tab', dataset: { tab: id }, 'aria-label': name, title: name,
        onclick: () => { state.tab = id; renderTeachPanel(el); },
      }, label))),
      ...TABS.map(([id]) => h('div', { dataset: { box: id } })));
  }
  for (const tab of el.querySelectorAll('[role="tab"]')) {
    const on = tab.dataset.tab === state.tab;
    tab.setAttribute('aria-selected', String(on));
    tab.setAttribute('aria-pressed', String(on));
  }
  for (const box of el.querySelectorAll('[data-box]')) box.hidden = box.dataset.box !== state.tab;
  const box = el.querySelector(`[data-box="${state.tab}"]`);
  if (state.tab === 'notes') {
    // Notes are only rebuilt when the unit changes, so open sections stay open.
    if (onlyResults && box.firstChild) return;
    if (!drawnNotes || drawnNotes.content !== state.content) drawnNotes = { content: state.content, el: h('div', {}, notes()) };
    if (box.firstChild !== drawnNotes.el) fill(box, drawnNotes.el);
  } else if (state.tab === 'results') {
    fill(box, resultsPanel(() => renderTeachPanel(el)));
  } else {
    const panel = state.tab === 'breakouts' ? breakoutsPanel() : state.tab === 'captions' ? captionsPanel() : chatView.el;
    if (box.firstChild !== panel) fill(box, panel);
    if (state.tab === 'chat') chatView.seen();
  }
}
