// Host (teacher) app: Class · Lesson · Teaching panel (SPEC §11).
import { h, fill, toast, clientId, speechSupported, setLevel, allUnits, unitLabel, setMediaToken } from '../shared/dom.js';
import { Connection } from '../shared/ws-client.js';
import { state } from './state.js';
import { renderClassPanel, tickQueue } from './class-panel.js';
import { renderLessonPanel, markLive } from './lesson-panel.js';
import { renderTeachPanel, setChat } from './teach-panel.js';
import { captionsPanel, download } from './captions-panel.js';
import { createCaptions } from '../shared/captions.js';
import { createChat } from '../shared/chat.js';
import { createSharedMedia } from '../shared/shared-media.js';
import { anyPlaying } from '../shared/player.js';
import { Recognizer, recognitionSupported, setSpeechCourse, NOTICE } from '../shared/speech.js';
import { renderPicker } from './picker.js';
import { tickBreakouts, timeLeft } from './breakouts.js';
import { AudioEngine } from '../shared/audio-engine.js';
import { createBoardView } from '../shared/board-view.js';
import { createImagePanel } from './images.js';
import { speaking, repaintSpeaking } from '../shared/speaking.js';
import { volumeSlider } from '../shared/volume.js';

const root = document.getElementById('app');
const url = new URL(location.href);
if (url.searchParams.get('key')) {
  sessionStorage.setItem('se.hostKey', url.searchParams.get('key'));
  // Keep the key off the screen in case the teacher shares it.
  url.searchParams.delete('key');
  history.replaceState(null, '', url);
}
const hostKey = sessionStorage.getItem('se.hostKey');

// The "Class settings" menu closes when you click elsewhere or press Escape.
const closeMenus = (except) => {
  for (const menu of document.querySelectorAll('details.settings[open]')) if (!menu.contains(except)) menu.open = false;
};
document.addEventListener('click', (e) => closeMenus(e.target));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(null); });

let shell = null;
let connection = null;
let micReported = false;

const audio = new AudioEngine({
  send: (frame) => connection?.sendAudio(frame),
  onSpeaking: speaking,
  onChange: () => renderAudio(),
  isPlaying: anyPlaying,
});

const captions = createCaptions();
captions.el.classList.add('floating');
const recognizer = new Recognizer({
  onCaption: (text, final) => connection?.send('caption', { text: text.slice(0, 600), final }),
  onNotice: (text) => toast(text),
});
const shared = createSharedMedia({ isHost: true, send: (t, payload) => state.send(t, payload) });
const chat = createChat({
  send: (t, payload) => state.send(t, payload),
  isHost: true,
  me: () => 'host',
  people: () => state.participants,
  rooms: () => state.breakouts?.rooms || [],
  visible: () => state.tab === 'chat',
  onUnread: (n) => {
    const button = shell?.right.querySelector('[data-tab="chat"]');
    if (button) fill(button, 'Chat', n ? h('span', { class: 'badge' }, String(n)) : null);
  },
});
setChat(chat);

const whiteboard = createBoardView({
  isHost: true,
  send: (t, payload) => state.send(t, payload),
  me: () => 'host',
  people: () => state.participants,
});
const pictures = createImagePanel((...image) => whiteboard.addImage(...image));

/** The board takes the lesson and notes columns while it is open. */
function showBoard(open) {
  state.boardOpen = open;
  if (!shell) return;
  shell.main.classList.toggle('boarding', open);
  shell.boardBox.hidden = !open;
  shell.boardButton.setAttribute('aria-pressed', String(open));
  if (open) whiteboard.refresh();
}
function setBoard(board) {
  const opened = board?.writer && board.writer !== state.boardWriter;
  state.boardWriter = board?.writer ?? null;
  whiteboard.set(board);
  if (opened) showBoard(true);
}
state.openBoard = () => showBoard(true);

const talking = () => state.talk || state.ptt || state.broadcasting;
const syncCaptions = () => recognizer.setActive(Boolean(state.room?.captionsOn) && talking());
document.addEventListener('pointerdown', () => { if (shell) audio.unlock(); }, true);

/** The teacher's microphone is on while Talk, Space or the broadcast button asks for it. */
function syncMic() {
  const on = Boolean(state.room) && talking();
  syncCaptions();
  audio.setMic(on).then(() => {
    const live = audio.wantMic && Boolean(audio.stream) && !audio.error;
    if (live !== micReported && connection.send('mic', { on: live })) micReported = live;
    renderAudio();
  });
}

state.setBroadcast = (on) => {
  if (state.broadcasting === on) return;
  state.broadcasting = on;
  audio.unlock();
  state.send('voiceBroadcast', { on });
  syncMic();
};

// Push-to-talk: hold Space, except while typing or operating a control from the keyboard.
const usesSpace = (el) => el.matches?.('input, textarea, select, [contenteditable="true"]')
  || (el.matches?.('button, summary, a') && el.matches(':focus-visible'))
  || Boolean(el.closest?.('dialog'));

function pushToTalk(on) {
  if (state.ptt === on) return;
  state.ptt = on;
  syncMic();
}

document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !shell || e.ctrlKey || e.metaKey || e.altKey || usesSpace(e.target)) return;
  e.preventDefault();
  if (!e.repeat) { audio.unlock(); pushToTalk(true); }
});
document.addEventListener('keyup', (e) => {
  if (e.code !== 'Space' || !state.ptt) return;
  e.preventDefault();
  pushToTalk(false);
});
window.addEventListener('blur', () => pushToTalk(false));

function renderAudio() {
  if (!shell) return;
  const on = state.talk || state.ptt || state.broadcasting;
  shell.talk.textContent = on ? '🎙 Talking' : '🎙 Talk';
  shell.talk.setAttribute('aria-pressed', String(state.talk));
  shell.enable.hidden = audio.running || !audio.supported;
  shell.micError.hidden = !audio.error;
  shell.micError.firstChild.textContent = audio.error;
}

const message = (title, text) => {
  shell = null;
  fill(root, h('main', { class: 'start' }, h('div', { class: 'card' }, h('h1', {}, title), h('p', {}, text))));
};

if (!hostKey) {
  message('Teacher access', 'Open the teacher link printed by the classroom server (it ends in /host?key=…).');
} else {
  connection = new Connection({
    onAudio: (data) => audio.receive(data),
    hello: () => ({ role: 'host', hostKey, clientId: clientId('se.hostClientId'), captionsSupported: speechSupported() }),
    onStatus: (online) => {
      state.online = online;
      if (shell) shell.status.textContent = online ? '' : 'Reconnecting…';
    },
    onMessage: (t, msg) => receive(t, msg, connection),
  });
  state.send = (t, payload) => {
    if (!connection.send(t, payload)) toast('Offline. Reconnecting…');
  };
}

function unitPicker(selected, onchange, label) {
  const select = h('select', { 'aria-label': label, onchange });
  const byLevel = {};
  for (const u of allUnits(state.index)) (byLevel[`${u.course} · ${u.level}`] ??= []).push(u);
  for (const [group, units] of Object.entries(byLevel)) {
    select.append(h('optgroup', { label: group }, units.map((u) => h('option', { value: u.ref }, unitLabel(u)))));
  }
  if (state.index.exams.length) {
    select.append(h('optgroup', { label: 'Exams' }, state.index.exams.map((e) => h('option', { value: e.ref }, e.title))));
  }
  if (selected) select.value = selected;
  return select;
}

function startScreen() {
  shell = null;
  state.talk = state.ptt = state.broadcasting = false;
  audio.release();
  recognizer.setActive(false);
  shared.update(null);
  captions.clear();
  chat.reset([]);
  state.transcript = [];
  renderPicker(root, (ref) => {
    audio.unlock(); // while we still have the click
    state.send('createClass', { ref });
  });
}

function classScreen() {
  const openMic = h('button', { type: 'button', class: 'btn', onclick: () => state.send('mode', { openMic: !state.room.openMic }) });
  const lock = h('button', { type: 'button', class: 'btn', onclick: () => state.send('lock', { on: !state.room.locked }) });
  shell = {
    openMic, lock,
    status: h('span', { class: 'muted', role: 'status' }),
    talk: h('button', {
      type: 'button', class: 'btn talk', title: 'Or hold the Space bar',
      onclick: () => { state.talk = !state.talk; audio.unlock(); if (audio.error) audio.retry(); syncMic(); renderAudio(); },
    }),
    enable: h('button', { type: 'button', class: 'btn primary', hidden: true, onclick: () => audio.unlock() }, '🔊 Enable audio'),
    micError: h('div', { class: 'alertbar', role: 'alert', hidden: true }, h('span', {}),
      h('button', { type: 'button', class: 'btn small', onclick: () => audio.retry().then(syncMic) }, 'Try again')),
    timeUp: h('div', { class: 'alertbar', role: 'alert', hidden: true }, h('span', {}, 'Breakout time is up.'),
      h('button', { type: 'button', class: 'btn small primary', onclick: () => state.send('breakout', { op: 'close' }) }, 'Close rooms')),
    where: h('span', { class: 'tag' }),
    captions: h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        if (!state.room.captionsOn && !recognitionSupported()) toast(NOTICE);
        state.send('captions', { on: !state.room.captionsOn });
      },
    }),
    headphones: h('button', {
      type: 'button', class: 'btn', title: 'When off, quiet sounds are not sent while a device is playing a voice (no echo from speakers).',
      onclick: () => state.send('headphones', { on: !state.room.headphones }),
    }),
    online: h('button', {
      type: 'button', class: 'btn',
      onclick: () => state.send('tunnel', { on: !['downloading', 'starting', 'online'].includes(state.tunnel.state) }),
    }),
    picker: h('span', { class: 'unitpick' }),
    boardButton: h('button', { type: 'button', class: 'btn', onclick: () => showBoard(!state.boardOpen) }, '🖊 Whiteboard'),
    boardBox: h('section', { class: 'boardbox', 'aria-label': 'Whiteboard', hidden: true }, whiteboard.el, pictures),
    left: h('section', { 'aria-label': 'Class' }),
    centre: h('section', { 'aria-label': 'Lesson' }),
    right: h('section', { class: 'teach', 'aria-label': 'Teaching panel' }),
  };
  fill(root,
    h('header', { class: 'bar' },
      h('span', {}, 'Class code ', h('span', { class: 'code', id: 'room-code' }, state.room.code)),
      shell.picker, shell.where, shell.status, h('span', { class: 'spacer' }),
      shell.talk, h('span', { class: 'meter', role: 'img', 'aria-label': 'Microphone level', dataset: { speaker: 'self' } }),
      volumeSlider(audio), shell.enable,
      h('button', { type: 'button', class: 'btn', onclick: () => state.send('activity', { activity: { kind: 'blank' } }) }, '👀 Eyes on me'),
      shell.boardButton,
      shell.online,
      h('details', { class: 'settings' },
        h('summary', { class: 'btn' }, '⚙ Class settings'),
        h('div', { class: 'menu' }, shell.captions, openMic, shell.headphones, lock)),
      h('button', {
        type: 'button', class: 'btn danger',
        onclick: () => { if (confirm('End the class for everyone?')) state.send('end'); },
      }, 'End class')),
    shell.micError, shell.timeUp, shared.audioBar,
    shell.main = h('main', { class: 'columns' }, shell.left, h('div', { class: 'middle' }, shared.videoBox, shell.centre), shell.right, shell.boardBox),
    captions.el);
  showBoard(Boolean(state.boardOpen));
}

function renderBar() {
  shell.openMic.textContent = state.room.openMic ? '🎙 Open mic: ON' : '🎙 Open mic: OFF';
  shell.openMic.setAttribute('aria-pressed', String(state.room.openMic));
  shell.lock.textContent = state.room.locked ? '🔒 Locked' : '🔓 Unlocked';
  shell.lock.setAttribute('aria-pressed', String(state.room.locked));
  const space = state.participants.find((p) => p.id === 'host')?.space;
  const room = state.breakouts?.rooms.find((r) => r.id === space);
  shell.where.hidden = !room;
  shell.where.textContent = room ? `You are in ${room.name}` : '';
  shell.captions.textContent = state.room.captionsOn ? '💬 Live captions: ON' : '💬 Live captions: OFF';
  shell.captions.setAttribute('aria-pressed', String(state.room.captionsOn));
  shell.headphones.textContent = state.room.headphones ? '🎧 Everyone uses headphones' : '🔈 Echo guard: ON';
  shell.headphones.setAttribute('aria-pressed', String(state.room.headphones));
  const status = state.tunnel.state;
  shell.online.textContent = status === 'online' ? '🌐 Online: ON' : status === 'downloading' ? '🌐 Downloading…' : status === 'starting' ? '🌐 Connecting…' : '🌐 Online class';
  shell.online.setAttribute('aria-pressed', String(status === 'online'));
  audio.guard = !state.room.headphones;
  if (!state.room.captionsOn) captions.clear();
  syncCaptions();
  chat.update(state.room.chatOn);
  renderAudio();
}

function receive(t, msg, connection) {
  if (t === 'welcome') {
    state.index = msg.index;
    state.room = msg.room;
    state.participants = msg.participants;
    state.content = msg.content;
    state.activity = msg.activity;
    state.urls = msg.urls;
    state.addresses = msg.addresses || [];
    state.tunnel = msg.tunnel;
    state.transcript = msg.transcript || [];
    setSpeechCourse(msg.content?.course);
    state.breakouts = msg.breakouts;
    state.serverSkew = msg.serverTime - Date.now();
    micReported = false;
    state.results = msg.results || {};
    state.sheetId = msg.activity && state.results[msg.activity.id] ? msg.activity.id : Object.keys(state.results).at(-1) ?? null;
    if (!state.room) return startScreen();
    classScreen();
    setMediaToken('se_host', msg.mediaToken);
    shared.update(msg.media);
    chat.reset(msg.chat || []);
    setLevel(state.content?.level);
    fill(shell.picker, unitPicker(state.room.ref, (e) => state.send('setUnit', { ref: e.target.value }), 'Unit of this class'));
    renderBar();
    renderClassPanel(shell.left);
    renderLessonPanel(shell.centre);
    renderTeachPanel(shell.right);
    setBoard(msg.board);
    syncMic();
  } else if (t === 'toast') {
    toast(msg.message);
  } else if (t === 'error') {
    if (msg.code === 'bad-key') {
      sessionStorage.removeItem('se.hostKey');
      connection.stop();
      message('Teacher access', msg.message);
    } else toast(msg.message);
  } else if (!shell) {
    // nothing else matters on the start screen
  } else if (t === 'state') {
    state.room = msg.room;
    state.participants = msg.participants;
    state.breakouts = msg.breakouts;
    if (msg.breakouts) state.serverSkew = msg.breakouts.now - Date.now();
    renderBar();
    renderClassPanel(shell.left);
    renderTeachPanel(shell.right, { onlyResults: true });
    whiteboard.refresh();
    repaintSpeaking();
  } else if (t === 'caption') {
    captions.add(msg);
    if (msg.final) {
      state.transcript.push({ time: Date.now(), name: msg.name, text: msg.text });
      if (state.tab === 'captions') captionsPanel();
    }
  } else if (t === 'board') {
    setBoard(msg.board);
    renderClassPanel(shell.left);
  } else if (t === 'boardOp') {
    whiteboard.apply(msg);
  } else if (t === 'chat') {
    chat.add(msg.message);
  } else if (t === 'chatDelete') {
    chat.remove(msg.id);
  } else if (t === 'media') {
    shared.update(msg);
  } else if (t === 'urls') {
    state.urls = msg.urls;
    state.addresses = msg.addresses;
    renderClassPanel(shell.left);
  } else if (t === 'tunnel') {
    state.tunnel = msg;
    renderBar();
    renderClassPanel(shell.left);
  } else if (t === 'file') {
    download(msg.name, msg.content, msg.type);
  } else if (t === 'speaking') {
    const p = state.participants.find((x) => x.id === msg.id);
    if (p) speaking(p.shortId, msg.level);
  } else if (t === 'activity') {
    state.activity = msg.activity;
    markLive(shell.centre);
    if (msg.activity && state.results[msg.activity.id]) {
      state.sheetId = msg.activity.id;
      state.tab = 'results';
    }
    renderTeachPanel(shell.right);
  } else if (t === 'results') {
    state.results[msg.sheet.activityId] = msg.sheet;
    state.sheetId ??= msg.sheet.activityId;
    renderTeachPanel(shell.right, { onlyResults: true });
  }
}

setInterval(() => {
  tickQueue();
  tickBreakouts();
  if (shell) shell.timeUp.hidden = !(state.breakouts?.open && timeLeft() !== null && timeLeft() <= 0);
}, 500);
