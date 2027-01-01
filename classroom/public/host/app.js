// Host (teacher) app: Class · Lesson · Teaching panel (SPEC §11).
import { h, fill, toast, clientId, speechSupported, setLevel, allUnits, unitLabel } from '../shared/dom.js';
import { Connection } from '../shared/ws-client.js';
import { state } from './state.js';
import { renderClassPanel, tickQueue } from './class-panel.js';
import { renderLessonPanel, markLive } from './lesson-panel.js';
import { renderTeachPanel } from './teach-panel.js';
import { renderPicker } from './picker.js';
import { tickBreakouts, timeLeft } from './breakouts.js';
import { AudioEngine } from '../shared/audio-engine.js';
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

let shell = null;
let connection = null;
let micReported = false;

const audio = new AudioEngine({
  send: (frame) => connection?.sendAudio(frame),
  onSpeaking: speaking,
  onChange: () => renderAudio(),
});
document.addEventListener('pointerdown', () => { if (shell) audio.unlock(); }, true);

/** The teacher's microphone is on while Talk, Space or the broadcast button asks for it. */
function syncMic() {
  const on = Boolean(state.room) && (state.talk || state.ptt || state.broadcasting);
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
    picker: h('span', {}),
    left: h('section', { 'aria-label': 'Class' }),
    centre: h('section', { 'aria-label': 'Lesson' }),
    right: h('section', { class: 'teach', 'aria-label': 'Teaching panel' }),
  };
  fill(root,
    h('header', { class: 'bar' },
      h('span', {}, 'Class code ', h('span', { class: 'code', id: 'room-code' }, state.room.code)),
      shell.picker, shell.where, shell.status, h('span', { class: 'spacer' }),
      shell.talk, h('span', { class: 'meter', role: 'img', 'aria-label': 'Microphone level', dataset: { speaker: 'self' } }),
      volumeSlider(audio), shell.enable, openMic, lock,
      h('button', { type: 'button', class: 'btn', onclick: () => state.send('activity', { activity: { kind: 'blank' } }) }, '👀 Eyes on me'),
      h('button', {
        type: 'button', class: 'btn danger',
        onclick: () => { if (confirm('End the class for everyone?')) state.send('end'); },
      }, 'End class')),
    shell.micError, shell.timeUp,
    h('main', { class: 'columns' }, shell.left, shell.centre, shell.right));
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
    state.breakouts = msg.breakouts;
    state.serverSkew = msg.serverTime - Date.now();
    micReported = false;
    state.results = msg.results || {};
    state.sheetId = msg.activity && state.results[msg.activity.id] ? msg.activity.id : Object.keys(state.results).at(-1) ?? null;
    if (!state.room) return startScreen();
    classScreen();
    setLevel(state.content?.level);
    fill(shell.picker, unitPicker(state.room.ref, (e) => state.send('setUnit', { ref: e.target.value }), 'Unit of this class'));
    renderBar();
    renderClassPanel(shell.left);
    renderLessonPanel(shell.centre);
    renderTeachPanel(shell.right);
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
    repaintSpeaking();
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
