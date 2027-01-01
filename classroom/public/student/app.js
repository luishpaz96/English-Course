// Student app: join screen, Now / Library / Results tabs and the raise-hand bar (SPEC §12).
import { h, fill, toast, clientId, speechSupported, clock, setLevel, allUnits, unitLabel, setMediaToken } from '../shared/dom.js';
import { Connection } from '../shared/ws-client.js';
import { state, applyResult, resetSession } from './state.js';
import { nowView, libraryView, resultsView, autoSubmit } from './views.js';
import { AudioEngine, micAdvice } from '../shared/audio-engine.js';
import { createCaptions } from '../shared/captions.js';
import { createChat } from '../shared/chat.js';
import { createSharedMedia } from '../shared/shared-media.js';
import { createBoardView } from '../shared/board-view.js';
import { anyPlaying } from '../shared/player.js';
import { Recognizer, recognitionSupported, setSpeechCourse, NOTICE } from '../shared/speech.js';
import { speaking, repaintSpeaking } from '../shared/speaking.js';
import { volumeSlider } from '../shared/volume.js';
import { blockedHelp, inAppBrowser, micStatus } from '../shared/mic-state.js';

const root = document.getElementById('app');
const params = new URLSearchParams(location.search);
const saved = () => ({ name: localStorage.getItem('se.name') || '', code: sessionStorage.getItem('se.code') || '' });

// A refresh rejoins automatically, unless the link is for another class.
const linkCode = params.get('code');
let credentials = saved().name && saved().code && (!linkCode || linkCode === saved().code) ? saved() : null;

const connection = new Connection({
  hello: () => credentials && { role: 'student', ...credentials, clientId: clientId(), captionsSupported: speechSupported() },
  onStatus: (online) => { state.online = online; renderChrome(); },
  onMessage: receive,
  onAudio: (data) => audio.receive(data),
});
const audio = new AudioEngine({
  send: (frame) => connection.sendAudio(frame),
  onSpeaking: speaking,
  onChange: () => { if (shell) { reportMic(); renderChrome(); } },
  isPlaying: anyPlaying,
});

const captions = createCaptions();
const recognizer = new Recognizer({
  onCaption: (text, final) => connection.send('caption', { text: text.slice(0, 600), final }),
  onNotice: (message) => toast(message),
});
state.recognizer = recognizer;
const shared = createSharedMedia({ isHost: false, send: () => {} });
const chat = createChat({
  send: (t, payload) => state.send(t, payload),
  isHost: false,
  me: () => state.you?.id,
  people: () => state.participants,
  rooms: () => state.breakouts?.rooms || [],
  visible: () => state.tab === 'chat',
  onUnread: (n) => {
    const button = shell?.tabs.chat;
    if (button) fill(button, 'Chat', n ? h('span', { class: 'badge' }, String(n)) : null);
  },
});
let warned = false;

const whiteboard = createBoardView({
  isHost: false,
  send: (t, payload) => state.send(t, payload),
  me: () => state.you?.id,
  people: () => state.participants,
});

function setBoard(board) {
  // The board comes to the front when it appears, or when it is my turn.
  const news = board && (!whiteboard.board || (board.writer === state.you?.id && whiteboard.board.writer !== board.writer));
  const gone = !board && whiteboard.board;
  whiteboard.set(board);
  if (news) state.tab = 'now';
  if (news || gone) renderMain();
}

/** Caption my own voice while the teacher has captions on and I may speak. */
function syncCaptions(may) {
  const wanted = state.captionsOn && may && !state.selfMuted;
  if (wanted && !recognitionSupported() && !warned) { warned = true; toast(NOTICE); }
  recognizer.setActive(wanted);
  if (!state.captionsOn) captions.clear();
}
// Any tap lets the browser start (or resume) sound.
document.addEventListener('pointerdown', () => { if (shell) { audio.unlock(); shared.unlock(); } }, true);
state.send = (t, payload) => {
  if (!connection.send(t, payload)) toast('You are offline. Reconnecting…');
};
state.render = () => renderMain();

let shell = null;

function showJoin(error = '') {
  shell = null;
  setLevel('');
  const name = h('input', { type: 'text', name: 'name', required: true, maxlength: 30, autocomplete: 'nickname', value: saved().name });
  const code = h('input', {
    type: 'text', name: 'code', required: true, inputmode: 'numeric', pattern: '\\d{4}', maxlength: 4, autocomplete: 'off',
    value: linkCode || saved().code,
  });
  fill(root, h('main', { class: 'join' },
    h('p', { class: 'eyebrow' }, 'Saturday English'),
    h('h1', {}, 'Live Classroom'),
    browserWarning(() => code.value),
    h('form', {
      class: 'card',
      onsubmit: (e) => {
        e.preventDefault();
        credentials = { name: name.value.trim(), code: code.value.trim() };
        audio.unlock();
        localStorage.setItem('se.name', credentials.name);
        sessionStorage.setItem('se.code', credentials.code);
        if (connection.stopped) connection.restart();
        else connection.greet();
      },
    },
    h('label', {}, 'Your name', name),
    h('label', {}, 'Class code', code),
    h('p', { class: 'error', role: 'alert' }, error),
    h('button', { class: 'btn primary', type: 'submit' }, 'Join the class')),
    h('p', { class: 'muted' }, 'Tip: use headphones during the class to avoid echo.'),
    limitedBrowser() ? h('p', { class: 'card', role: 'note' }, 'For voice and captions, use Chrome, Edge or Safari.') : null));
}

/** The class link, to paste into another browser. */
function copyLink(code = credentials?.code || sessionStorage.getItem('se.code') || linkCode) {
  const url = `${location.origin}/${code ? `?code=${encodeURIComponent(code)}` : ''}`;
  if (!navigator.clipboard) return window.prompt('Copy this link:', url);
  navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => window.prompt('Copy this link:', url));
}

const copyButton = (code) => h('button', { type: 'button', class: 'btn small copylink', onclick: () => copyLink(code?.()) }, 'Copy link');

function browserWarning(code) {
  const text = micAdvice() || (inAppBrowser(navigator.userAgent)
    ? 'Voice may not work here. Open this link in Chrome or Safari (⋮ or Share → Open in browser).' : null);
  return text ? h('div', { class: 'card inapp', role: 'alert' }, h('p', {}, text), copyButton(code)) : null;
}

const limitedBrowser = () => /Firefox|FxiOS|OPR\/|Opera|SamsungBrowser/.test(navigator.userAgent)
  || !/Chrome|CriOS|Safari|Edg/.test(navigator.userAgent);

function buildShell() {
  const els = {
    title: h('span', {}),
    dot: h('span', { class: 'dot', role: 'img' }),
    name: h('span', { class: 'name' }),
    main: h('main', { id: 'view', role: 'tabpanel' }),
    floor: h('div', { class: 'floor', 'aria-live': 'assertive', hidden: true },
      h('span', {}), h('button', { type: 'button', class: 'btn tapmic', hidden: true, onclick: () => audio.tap() }, '🎙 Tap to turn on your microphone')),
    room: h('div', { class: 'roombanner', 'aria-live': 'polite', hidden: true }),
    micError: h('div', { class: 'micerror', role: 'alert', hidden: true },
      h('span', {}), micAdvice() ? copyButton() : null,
      h('button', { type: 'button', class: 'btn small', onclick: () => audio.retry() }, 'Try again')),
    enable: h('button', { type: 'button', class: 'btn primary enable', hidden: true, onclick: () => audio.unlock() }, '🔊 Enable audio'),
    mute: h('button', { type: 'button', class: 'btn mute', hidden: true, onclick: () => { state.selfMuted = !state.selfMuted; syncMic(); renderChrome(); } }),
    speakers: h('div', { class: 'speakers', 'aria-label': 'Who is with you' }),
    hand: h('button', { type: 'button', class: 'btn primary hand', onclick: () => state.send('hand', { up: !me()?.handRaised }) }),
    mic: h('span', { class: 'mic', 'aria-live': 'polite' }),
    help: h('p', { class: 'michelp', hidden: true }),
    test: h('button', { type: 'button', class: 'btn small testmic', onclick: () => audio.testMic(showTest) }, '🎙 Test microphone'),
    meter: h('div', { class: 'mictest', hidden: true, role: 'status' },
      h('div', { class: 'meter' }, h('i', {})), h('span', {}), micAdvice() ? copyButton() : null),
    tabs: {},
  };
  const tab = (id, label) => (els.tabs[id] = h('button', {
    type: 'button', role: 'tab', 'aria-controls': 'view', onclick: () => { state.tab = id; renderMain(); },
  }, label));
  fill(root,
    h('header', { class: 'top' },
      h('div', { class: 'title' }, els.dot, els.title, els.name),
      h('nav', { class: 'tabs', role: 'tablist' }, tab('now', 'Now'), tab('library', 'Library'), tab('results', 'Results'), tab('chat', 'Chat'))),
    els.media = h('div', { class: 'media-slot' }, shared.videoBox),
    els.main,
    h('footer', { class: 'bottom' }, captions.el, shared.audioBar, els.room, els.floor, els.micError, els.speakers,
      h('div', { class: 'row' }, els.hand, els.mute, els.enable),
      els.meter, els.help,
      h('div', { class: 'row small' }, els.mic, els.test, volumeSlider(audio))));
  return els;
}

let meterTimer = null;
function showTest({ state: step, level, heard, message }) {
  if (!shell) return;
  clearTimeout(meterTimer);
  shell.meter.hidden = false;
  shell.meter.dataset.state = step;
  shell.meter.querySelector('i').style.width = `${Math.round((level / 255) * 100)}%`;
  const copy = shell.meter.querySelector('.copylink');
  if (copy) copy.hidden = step !== 'error';
  shell.meter.querySelector('span').textContent = step === 'asking' ? 'Waiting for permission…'
    : step === 'error' ? message
      : heard ? 'We can hear you ✓' : step === 'done' ? 'We didn’t hear anything. Check your microphone and try again.' : 'Say something…';
  shell.test.disabled = step === 'asking' || step === 'listening';
  if (step === 'done') meterTimer = setTimeout(() => { shell.meter.hidden = true; }, 6000);
}

const me = () => state.participants.find((p) => p.id === state.you?.id);

function renderChrome() {
  if (!shell) return;
  const p = me();
  shell.dot.classList.toggle('on', state.online);
  shell.dot.setAttribute('aria-label', state.online ? 'Connected' : 'Reconnecting');
  shell.title.textContent = state.online ? state.content ? unitLabel(state.content) : 'Your class' : 'Reconnecting…';
  shell.name.textContent = p?.name || '';
  shell.hand.textContent = p?.handRaised ? '✋ Lower hand' : '✋ Raise hand';
  shell.hand.setAttribute('aria-pressed', String(Boolean(p?.handRaised)));
  shell.hand.disabled = !state.online || Boolean(p?.hasFloor);
  const may = maySpeak(p);
  const live = may && !state.selfMuted && audio.live;
  const needsTap = may && !state.selfMuted && audio.needsTap && !audio.pending;
  const why = p?.hasFloor ? 'You have the floor' : p && p.space !== 'main' ? '' : state.openMic && may ? 'Open discussion' : '';
  shell.floor.hidden = !why && !needsTap;
  shell.floor.firstChild.textContent = why || needsTap ? `${why || 'Practice time'} — your microphone is ${live ? 'on' : 'off'}` : '';
  shell.floor.lastChild.hidden = !needsTap;
  shell.floor.classList.toggle('off', !live);
  shell.mute.hidden = !may;
  shell.mute.textContent = state.selfMuted ? '🔇 Unmute' : '🎙 Mute';
  shell.mute.setAttribute('aria-pressed', String(state.selfMuted));
  shell.micError.hidden = !audio.error;
  shell.micError.firstChild.textContent = audio.error;
  shell.enable.hidden = audio.running || !audio.supported;
  shell.mic.textContent = micStatus({
    mutedByTeacher: p?.muted, may, selfMuted: state.selfMuted, blocked: audio.blocked, error: audio.error,
    pending: audio.pending, needsTap, live, handRaised: p?.handRaised,
  });
  shell.help.hidden = !audio.blocked || Boolean(audio.error && may);
  shell.help.textContent = audio.blocked ? micAdvice() || blockedHelp(navigator.userAgent) : '';
  renderRoom(p);
  renderSpeakers(p);
  syncCaptions(may);
  chat.update(state.chatOn);
}

const maySpeak = (p) => Boolean(p && !p.muted && (p.hasFloor || p.space !== 'main' || state.openMic));

/** Switch the microphone to match what the class allows right now. */
function syncMic() {
  const p = me();
  const may = maySpeak(p);
  if (may && !state.couldSpeak) state.selfMuted = false; // a new turn starts unmuted
  state.couldSpeak = may;
  const on = may && !state.selfMuted;
  audio.setMic(on).then(() => {
    reportMic();
    renderChrome();
  });
}

function reportMic() {
  const on = audio.wantMic && Boolean(audio.stream) && !audio.error && !audio.needsTap;
  if (on !== state.micReported && connection.send('mic', { on })) state.micReported = on;
}

function renderRoom(p) {
  const room = p && state.breakouts?.open && state.breakouts.rooms.find((r) => r.id === p.space);
  shell.room.hidden = !room;
  if (!room) return;
  const others = state.participants.filter((x) => x.id !== p.id && x.space === room.id);
  const names = others.map((x) => (x.role === 'host' ? 'your teacher' : x.name));
  const left = state.breakouts.endsAt ? ` · ${clock(state.breakouts.endsAt - (Date.now() + state.clockSkew))} left` : '';
  shell.room.textContent = `You're in ${room.name}${names.length ? ` with ${names.join(' and ')}` : ''}${left}`;
}

function renderSpeakers(p) {
  const together = state.participants.filter((x) => x.id !== p?.id && x.online && (x.space === p?.space || x.broadcasting));
  fill(shell.speakers,
    p ? h('span', { class: 'person' }, h('span', { class: 'speaker', dataset: { speaker: 'self' } }), 'You') : null,
    together.map((x) => h('span', { class: 'person' }, h('span', { class: 'speaker', dataset: { speaker: x.shortId } }), x.name)));
  repaintSpeaking();
}

function renderMain() {
  if (!shell) return;
  for (const [id, button] of Object.entries(shell.tabs)) button.setAttribute('aria-selected', String(state.tab === id));
  shell.media.hidden = state.tab !== 'now';
  setLevel((state.tab === 'now' && state.activity?.level) || (state.tab === 'library' && state.lesson?.level) || state.content?.level);
  if (state.tab === 'chat') {
    // Keep the same element, so a half-written message survives.
    if (shell.main.firstChild !== chat.el) fill(shell.main, chat.el);
    return chat.seen();
  }
  if (state.tab === 'now' && whiteboard.board) {
    if (shell.main.firstChild !== whiteboard.el) fill(shell.main, whiteboard.el);
    return whiteboard.refresh();
  }
  const view = { now: nowView, library: libraryView, results: resultsView }[state.tab];
  fill(shell.main, view());
}

function leave(message) {
  credentials = null;
  sessionStorage.removeItem('se.code');
  resetSession();
  audio.release();
  recognizer.setActive(false);
  shared.update(null);
  whiteboard.set(null);
  captions.clear();
  chat.reset([]);
  showJoin(message);
}

function applySwitches(msg) {
  state.captionsOn = msg.captionsOn;
  state.chatOn = msg.chatOn;
  audio.guard = !msg.headphones;
}

function receive(t, msg) {
  if (t === 'welcome') {
    state.you = msg.you;
    state.participants = msg.participants;
    state.index = msg.index;
    state.content = msg.content;
    state.activity = msg.activity;
    state.openMic = msg.openMic;
    state.clockSkew = msg.serverTime - Date.now();
    state.breakouts = msg.breakouts;
    state.breakoutActivity = msg.breakoutActivity;
    state.micReported = false;
    applySwitches(msg);
    setSpeechCourse(msg.content?.course);
    state.pron.clear();
    for (const sheet of msg.myPronunciation || []) {
      for (const [itemId, result] of Object.entries(sheet.items)) {
        state.pron.set(`${sheet.activityId}|${itemId}`, result);
        state.pronTitles.set(sheet.activityId, sheet.title);
      }
    }
    state.results.clear();
    (msg.myResults || []).forEach(applyResult);
    if (state.lesson && allUnits(state.index).every((u) => u.ref !== state.lesson.ref)) state.lesson = null;
    shell ??= buildShell();
    setMediaToken('se_class', msg.mediaToken);
    shared.update(msg.media);
    chat.reset(msg.chat || []);
    syncMic();
    whiteboard.set(msg.board);
    renderChrome();
    renderMain();
  } else if (t === 'board') {
    setBoard(msg.board);
  } else if (t === 'boardOp') {
    whiteboard.apply(msg);
  } else if (t === 'state') {
    state.participants = msg.participants;
    const had = state.openMic;
    const card = JSON.stringify(state.breakoutActivity);
    state.openMic = msg.openMic;
    state.breakouts = msg.breakouts;
    state.breakoutActivity = msg.breakoutActivity;
    applySwitches(msg);
    if (msg.breakouts) state.clockSkew = msg.breakouts.now - Date.now();
    state.micReported = Boolean(me()?.micOn); // the server may have switched it off while moving us
    syncMic();
    renderChrome();
    whiteboard.refresh();
    // The card of a breakout room replaces the "Now" screen while you are in it.
    if (card !== JSON.stringify(state.breakoutActivity)) {
      if (state.breakoutActivity) state.tab = 'now';
      renderMain();
    }
    if (had !== msg.openMic) toast(msg.openMic ? 'Open discussion: everyone can speak' : 'Open discussion ended');
  } else if (t === 'activity') {
    // A reveal re-sends the same activity: don't move the student around for that.
    const same = msg.activity && msg.activity.id === state.activity?.id;
    const y = window.scrollY;
    state.activity = msg.activity;
    if (!same) state.tab = 'now';
    renderMain();
    window.scrollTo(0, same ? y : 0);
  } else if (t === 'graded') {
    applyResult(msg);
    const y = window.scrollY;
    renderMain();
    window.scrollTo(0, y);
  } else if (t === 'lesson') {
    state.lesson = msg.content;
    if (state.tab === 'library') renderMain();
  } else if (t === 'caption') {
    captions.add(msg);
  } else if (t === 'chat') {
    chat.add(msg.message);
  } else if (t === 'chatDelete') {
    chat.remove(msg.id);
  } else if (t === 'media') {
    shared.update(msg);
  } else if (t === 'pronResult') {
    state.pron.set(`${msg.activityId}|${msg.itemId}`, msg.result);
    if (state.activity?.id === msg.activityId) state.pronTitles.set(msg.activityId, state.activity.title);
  } else if (t === 'toast') {
    toast(msg.message);
  } else if (t === 'kicked') {
    leave('You were removed from the class.');
  } else if (t === 'ended') {
    leave('The class has ended. See you next Saturday!');
  } else if (t === 'error') {
    if (msg.code === 'replaced') connection.stop();
    leave(msg.message);
  }
}

setInterval(() => {
  if (shell && state.breakouts?.open) renderRoom(me());
  const endsAt = state.activity?.endsAt;
  if (!endsAt) return;
  const left = endsAt - (Date.now() + state.clockSkew);
  const el = document.querySelector('.timer');
  if (el) el.textContent = left > 0 ? `Time left: ${clock(left)}` : 'Time is up';
  if (left <= 0) autoSubmit();
}, 500);

showJoin();
