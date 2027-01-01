// "Breakout rooms" tab (SPEC §8).
import { h, fill, clock } from '../shared/dom.js';
import { repaintSpeaking } from '../shared/speaking.js';
import { state, students } from './state.js';

const op = (name, extra = {}) => state.send('breakout', { op: name, ...extra });
const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn small ${cls}`, onclick }, label);

export const timeLeft = () => (state.breakouts?.endsAt ? state.breakouts.endsAt - (Date.now() + state.serverSkew) : null);

let view = null;

/** Controls that must survive re-rendering (typing, holding the button) are built once. */
function build() {
  const minutes = h('input', { type: 'text', inputmode: 'numeric', size: 3, value: '5', 'aria-label': 'Timer in minutes' });
  const text = h('input', { type: 'text', maxlength: 300, placeholder: 'Message to every room…', 'aria-label': 'Message to every room' });
  const hold = h('button', { type: 'button', class: 'btn small hold' }, '📣 Hold to talk to everyone');
  const press = (on) => state.setBroadcast(on);
  hold.addEventListener('pointerdown', (e) => { if (e.button === 0) press(true); });
  hold.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(true); } });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(false); } });
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, () => press(false));

  const els = {
    minutes, hold,
    countdown: h('strong', { role: 'timer' }),
    open: button('Open rooms', () => op('open', { minutes: Number(minutes.value) || 0 }), 'primary'),
    close: button('Close rooms', () => op('close')),
    set: button('Set timer', () => op('timer', { minutes: Number(minutes.value) || 0 })),
    list: h('div', {}),
    signature: '',
  };
  els.root = h('div', { id: 'breakouts' },
    h('div', { class: 'card' },
      h('div', { class: 'actions' },
        button('+ Add room', () => op('create')),
        h('label', {}, 'Minutes ', minutes), els.open, els.set, els.close),
      els.countdown),
    els.list,
    h('form', {
      class: 'card',
      onsubmit: (e) => {
        e.preventDefault();
        if (text.value.trim()) op('broadcast', { text: text.value.trim() });
        text.value = '';
      },
    }, text, h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn small' }, 'Send message'), hold)));
  return els;
}

const attachOptions = () => (state.content?.sections || []).flatMap((s) => {
  const title = s.title || s.type;
  if (s.type === 'roleplay') return [[s.id, `Role-play: ${title}`]];
  if (s.type === 'dialogue') return [[s.id, `Pronunciation: ${title}`]];
  if (s.type === 'vocab' || s.type === 'pron') return [[s.id, `Pronunciation: ${title}`]];
  return [];
});

function chip(student, rooms, current) {
  const select = h('select', {
    'aria-label': `Move ${student.name}`, onchange: (e) => op('assign', { studentId: student.id, roomId: e.target.value || null }),
  }, h('option', { value: '' }, 'Main room'), rooms.map((r) => h('option', { value: r.id }, r.name)));
  select.value = current;
  return h('li', {
    class: 'chip', draggable: 'true', dataset: { name: student.name },
    ondragstart: (e) => e.dataTransfer.setData('text/plain', student.id),
  },
  h('span', { class: 'speaker', dataset: { speaker: student.shortId } }),
  h('span', { class: `name${student.online ? '' : ' muted'}` }, student.name),
  select,
  button('1-to-1', () => op('practise', { studentId: student.id }), 'practise'));
}

function dropZone(roomId, ...children) {
  return h('div', {
    class: 'card roomcard', dataset: { room: roomId || 'main' },
    ondragover: (e) => e.preventDefault(),
    ondrop: (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      if (students().some((s) => s.id === id)) op('assign', { studentId: id, roomId });
    },
  }, children);
}

export function breakoutsPanel() {
  view ??= build();
  const { rooms, open } = state.breakouts || { rooms: [], open: false };
  view.open.textContent = open ? 'Move students now' : 'Open rooms';
  view.close.hidden = view.set.hidden = !open;
  tickBreakouts();

  const hostSpace = state.participants.find((p) => p.id === 'host')?.space || 'main';
  const signature = JSON.stringify([rooms, open, hostSpace, state.content?.ref, students().map((s) => [s.id, s.name, s.online, s.space])]);
  if (signature === view.signature) return view.root;
  view.signature = signature;

  const assigned = new Set(rooms.flatMap((r) => r.members));
  const byId = new Map(students().map((s) => [s.id, s]));
  const chips = (list, current) => h('ul', { class: 'chips' }, list.map((s) => chip(s, rooms, current)));

  fill(view.list,
    dropZone(null,
      h('h3', {}, 'Not in a room'),
      chips(students().filter((s) => !assigned.has(s.id)), ''),
      rooms.length ? null : h('p', { class: 'muted' }, 'Add a room, then choose or drag students into it. For a single student, press 1-to-1.')),
    rooms.map((r) => {
      const attach = h('select', {
        'aria-label': `Activity for ${r.name}`,
        onchange: (e) => op('attach', { roomId: r.id, attach: e.target.value ? { sectionId: e.target.value } : null }),
      }, h('option', { value: '' }, 'No activity'), attachOptions().map(([id, label]) => h('option', { value: id }, label)));
      attach.value = r.activity?.ref === state.content?.ref ? r.activity.sectionId : '';
      return dropZone(r.id,
        h('h3', {}, r.name, hostSpace === r.id ? h('span', { class: 'tag' }, 'You are here') : null),
        chips(r.members.map((id) => byId.get(id)).filter(Boolean), r.id),
        attach,
        h('div', { class: 'actions' },
          !open ? null : hostSpace === r.id ? button('Return to main', () => op('leave'), 'primary') : button('Join', () => op('join', { roomId: r.id }), 'primary'),
          button('Delete room', () => op('remove', { roomId: r.id }), 'danger')));
    }));
  repaintSpeaking();
  return view.root;
}

export function tickBreakouts() {
  const left = timeLeft();
  if (view) view.countdown.textContent = left === null ? '' : left > 0 ? `Rooms close in ${clock(left)}` : 'Time is up';
}
