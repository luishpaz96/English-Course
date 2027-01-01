// Left column: join link, raised hands and participants.
import { h, fill, clock } from '../shared/dom.js';
import { repaintSpeaking } from '../shared/speaking.js';
import { state, students } from './state.js';

const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn small ${cls}`, onclick }, label);

function joinCard() {
  const { tunnel } = state;
  // Only the chosen local address is shown (the server lists it first).
  const local = state.urls.slice(0, 1);
  const urls = tunnel.state === 'online' ? [tunnel.url, ...local] : local;
  const url = urls[0];
  if (!url) return null;
  return h('div', { class: 'card', id: 'joincard' },
    h('p', { class: 'eyebrow' }, tunnel.state === 'online' ? 'Online class · join from anywhere' : 'Students join here'),
    tunnel.message ? h('p', { class: tunnel.state === 'error' ? 'error' : 'muted', role: 'status' }, tunnel.message) : null,
    h('img', { class: 'join-qr', alt: 'QR code with the student link', src: `/api/qr?text=${encodeURIComponent(url)}` }),
    addressChooser(),
    urls.map((u) => h('p', { class: 'url' }, u)),
    button('Copy link', () => navigator.clipboard?.writeText(url)),
    howToJoin(),
    cannotConnect());
}

function addressChooser() {
  if (state.addresses.length < 2) return null;
  // The first entry is the chosen one.
  return h('label', { class: 'address' }, 'Address ',
    h('select', { id: 'address', onchange: (e) => state.send('address', { ip: e.target.value }) },
      state.addresses.map((a) => h('option', { value: a.ip }, `${a.ip} (${a.name})`))));
}

const cannotConnect = () => h('details', { class: 'howto', id: 'cannot-connect' },
  h('summary', {}, 'Students can’t connect?'),
  h('ul', {},
    h('li', {}, 'Use the same Wi-Fi. Avoid “guest” networks: they often stop devices from seeing each other.'),
    h('li', {}, 'If the computer asks about the firewall, allow access on private networks.'),
    state.addresses.length > 1 ? h('li', {}, 'Try another entry in “Address” above.') : null,
    h('li', {}, 'Or press “Online class” and share that link.')));

const howToJoin = () => h('details', { class: 'howto' },
  h('summary', {}, 'How students join'),
  h('ol', {},
    h('li', {}, 'Connect to the same Wi-Fi as this computer.'),
    h('li', {}, 'Scan the QR code (or type the address).'),
    h('li', {}, 'The first time, the browser shows a security warning: tap “Advanced”, then “Proceed”. The warning appears because this computer makes its own certificate; the secure (https) address is needed for the microphone to work.'),
    h('li', {}, 'Type their name and the class code.')),
  h('p', { class: 'muted' }, 'Not on the same Wi-Fi? Press “Online class” for a link that works from anywhere, with no warning.'));

const toBoard = (p) => button(p.id === state.boardWriter ? 'Back from board' : 'To the board', () => {
  state.send('board', { op: { type: 'writer', id: p.id === state.boardWriter ? null : p.id, floor: state.boardFloor } });
  if (p.id !== state.boardWriter) state.openBoard();
});

const roomName = (id) => state.breakouts?.rooms.find((r) => r.id === id)?.name || id;

const waited = (p) => clock(Date.now() - p.handTime);

export function tickQueue() {
  for (const el of document.querySelectorAll('[data-since]')) el.textContent = clock(Date.now() - Number(el.dataset.since));
}

let join = { key: '', el: null };

export function renderClassPanel(el) {
  const key = JSON.stringify([state.urls, state.addresses, state.tunnel]);
  if (join.key !== key || !join.el) join = { key, el: joinCard() };
  const queue = students().filter((p) => p.handRaised).sort((a, b) => a.handTime - b.handTime);
  fill(el,
    join.el,
    h('div', { class: 'card', id: 'queue' },
      h('h3', {}, `✋ Raised hands (${queue.length})`),
      queue.length
        ? h('ol', { class: 'people', 'aria-live': 'polite' }, queue.map((p) => h('li', {}, h('div', { class: 'who' },
          h('strong', {}, p.name),
          h('span', { class: 'muted', dataset: { since: p.handTime } }, waited(p)),
          button('Give floor', () => state.send('floor', { id: p.id, give: true }), 'primary'),
          toBoard(p)))))
        : h('p', { class: 'muted' }, 'Nobody is waiting.')),
    h('div', { class: 'card', id: 'participants' },
      h('h3', {}, `Students (${students().length})`),
      h('label', { class: 'boardfloor' },
        h('input', { type: 'checkbox', ...(state.boardFloor ? { checked: true } : {}), onchange: (e) => { state.boardFloor = e.target.checked; } }),
        ' “To the board” also gives the floor'),
      h('ul', { class: 'people' }, students().map((p) => h('li', { dataset: { name: p.name } },
        h('div', { class: 'who' },
          h('span', { class: `dot${p.online ? ' on' : ''}`, role: 'img', 'aria-label': p.online ? 'online' : 'offline' }),
          h('span', { class: 'speaker', dataset: { speaker: p.shortId } }),
          h('strong', {}, p.name),
          p.handRaised ? h('span', { class: 'tag' }, '✋ hand') : null,
          p.hasFloor ? h('span', { class: 'tag' }, '🗣 has the floor') : null,
          p.micOn ? h('span', { class: 'tag' }, '🎙 mic') : null,
          p.id === state.boardWriter ? h('span', { class: 'tag' }, '🖊 at the board') : null,
          p.muted ? h('span', { class: 'tag' }, '🔇 muted') : null,
          p.space !== 'main' ? h('span', { class: 'tag' }, roomName(p.space)) : null),
        h('div', { class: 'actions' },
          p.hasFloor
            ? button('Take floor', () => state.send('floor', { id: p.id, give: false }))
            : button('Give floor', () => state.send('floor', { id: p.id, give: true })),
          p.muted
            ? button('Unmute', () => state.send('mute', { id: p.id, muted: false }))
            : p.micOn || p.hasFloor ? button('Mute', () => state.send('mute', { id: p.id })) : null,
          toBoard(p),
          button('Remove', () => { if (confirm(`Remove ${p.name} from the class?`)) state.send('kick', { id: p.id }); }, 'danger')))))));
  repaintSpeaking();
}
