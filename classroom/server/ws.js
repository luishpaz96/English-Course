// WebSocket handling: validation, permissions and broadcasting (SPEC §4).
import { ClassRoom, RoomError, STATUSES } from './room.js';
import { findExercise, exercisesOf, stripForStudent } from './content.js';
import { checkHostKey } from './hostkey.js';
import { features } from './features.js';
import { boardHandlers } from './board.js';
import { route, createLimiter } from './audio-router.js';

const isStr = (v, max = 200) => typeof v === 'string' && v.length <= max;
const isBool = (v) => typeof v === 'boolean';
const isNum = (v) => Number.isFinite(v);
const isN = (v) => isNum(v) || isStr(v, 20);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isValue = (v) => isStr(v, 5000) || (Array.isArray(v) && v.length <= 20 && v.every((x) => isStr(x, 500)));
const isAnswers = (v) => isObj(v) && Object.keys(v).length <= 200 && Object.values(v).every(isValue);

// type -> [who may send it, payload check]
export const MESSAGES = {
  createClass: ['host', (m) => isStr(m.ref)],
  setUnit: ['host', (m) => isStr(m.ref)],
  lock: ['host', (m) => isBool(m.on)],
  end: ['host', () => true],
  kick: ['host', (m) => isStr(m.id)],
  floor: ['host', (m) => isStr(m.id) && isBool(m.give)],
  mode: ['host', (m) => isBool(m.openMic)],
  mute: ['host', (m) => isStr(m.id) && (m.muted === undefined || isBool(m.muted))],
  breakout: ['host', (m) => isStr(m.op, 20)
    && (m.roomId === undefined || m.roomId === null || isStr(m.roomId, 20))
    && (m.studentId === undefined || isStr(m.studentId, 20))
    && (m.minutes === undefined || (isNum(m.minutes) && m.minutes >= 0 && m.minutes <= 180))
    && (m.text === undefined || isStr(m.text, 300))
    && (m.attach === undefined || m.attach === null || (isObj(m.attach) && isStr(m.attach.sectionId, 60)))],
  voiceBroadcast: ['host', (m) => isBool(m.on)],
  activity: ['host', (m) => isObj(m.activity) && ['section', 'exercise', 'exam', 'blank', 'pronunciation'].includes(m.activity.kind)
    && (m.activity.sentences === undefined || (Array.isArray(m.activity.sentences) && m.activity.sentences.length <= 30 && m.activity.sentences.every((x) => isStr(x, 300))))],
  captions: ['host', (m) => isBool(m.on)],
  caption: ['all', (m) => isStr(m.text, 2000) && isBool(m.final)],
  headphones: ['host', (m) => isBool(m.on)],
  chat: ['all', (m) => isStr(m.text, 2000) && (m.to === undefined || m.to === null || isStr(m.to, 20))],
  chatToggle: ['host', (m) => isBool(m.on)],
  chatDelete: ['host', (m) => Number.isInteger(m.id)],
  media: ['host', (m) => ['play', 'pause', 'seek', 'stop', 'share'].includes(m.op) && ['audio', 'video'].includes(m.kind)
    && (m.at === undefined || (isNum(m.at) && m.at >= 0 && m.at <= 86_400))
    && (m.url === undefined || isStr(m.url, 600)) && (m.title === undefined || isStr(m.title, 200))
    && (m.ref === undefined || isStr(m.ref)) && (m.sectionId === undefined || isStr(m.sectionId, 60))
    && (m.part === undefined || (Number.isInteger(m.part) && m.part >= 0 && m.part < 20))],
  pron: ['student', (m) => isStr(m.activityId) && isStr(m.itemId, 20)
    && Array.isArray(m.alternatives) && m.alternatives.length <= 10 && m.alternatives.every((x) => isStr(x, 500))],
  board: ['all', (m) => isObj(m.op)],
  address: ['host', (m) => isStr(m.ip, 45)],
  tunnel: ['host', (m) => isBool(m.on)],
  export: ['host', () => true],
  reveal: ['host', (m) => isStr(m.activityId) && ['answers', 'script'].includes(m.what)],
  override: ['host', (m) => isStr(m.studentId) && isStr(m.activityId) && isStr(m.sectionId) && isN(m.n) && STATUSES.includes(m.status)],
  score: ['host', (m) => isStr(m.studentId) && isStr(m.activityId) && Number.isInteger(m.part) && isNum(m.points) && m.points >= 0 && m.points <= 1000],
  hand: ['student', (m) => isBool(m.up)],
  answer: ['student', (m) => isStr(m.activityId) && isStr(m.sectionId) && isAnswers(m.answers) && isBool(m.final)],
  open: ['all', (m) => isStr(m.ref)],
  mic: ['all', (m) => isBool(m.on)],
};

const MAX_BAD_CODES = 10;

export class Hub {
  constructor({ content, storage, hostKey, urlsFor, addresses, log = () => {} }) {
    this.addresses = addresses;
    this.log = log;
    this.content = content;
    this.storage = storage;
    this.hostKey = hostKey;
    this.urlsFor = urlsFor;
    this.room = null;
    this.clients = new Map(); // socket -> { role, id, ip }
    this.badCodes = new Map(); // ip -> { count, since }
  }

  attach(socket, ip) {
    const client = {
      role: null, id: null, ip, told: 0,
      limit: createLimiter(), // audio frames
      messageLimit: createLimiter({ rate: 30, burst: 150 }), // everything else: a looping client is ignored
      captionLimit: createLimiter({ rate: 10, burst: 20 }),
      chatLimit: createLimiter({ rate: 0.5, burst: 10 }),
    };
    this.clients.set(socket, client);
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('error', () => {});
    socket.on('message', (data, isBinary) => {
      try {
        if (isBinary) return this.audio(client, data);
        if (!client.messageLimit()) return;
        this.handle(socket, client, JSON.parse(data.toString()));
      } catch (err) {
        if (!(err instanceof SyntaxError)) console.error('[ws]', err);
      }
    });
    socket.on('close', () => this.closed(socket, client));
  }

  closed(socket, client) {
    this.clients.delete(socket);
    if (!client.id || !this.room) return;
    if ([...this.clients.values()].some((c) => c.id === client.id)) return;
    if (client.role === 'student') this.log(`${this.room.participants.get(client.id)?.name} left`);
    this.room.disconnect(client.id);
    this.broadcastState();
  }

  audio(client, frame) {
    if (!client.role || !client.limit()) return;
    const routed = route(this.room, client.id, frame);
    if (!routed) return;
    const to = new Set(routed.to);
    this.each((c) => to.has(c.id), (socket) => {
      // On a slow network, dropping audio beats letting the delay grow.
      if (socket.readyState === 1 && socket.bufferedAmount < 64 * 1024) socket.send(routed.data);
    });
    // The teacher still sees who is talking in rooms they are not in.
    if (client.role === 'student' && !to.has('host') && Date.now() - client.told > 200) {
      client.told = Date.now();
      this.toHosts('speaking', { id: client.id, level: frame[1] });
    }
  }

  send(socket, t, payload = {}) {
    if (socket.readyState === 1) socket.send(JSON.stringify({ t, ...payload }));
  }

  each(filter, fn) {
    for (const [socket, client] of this.clients) if (client.role && filter(client)) fn(socket, client);
  }

  toHosts(t, payload) { this.each((c) => c.role === 'host', (s) => this.send(s, t, payload)); }

  toStudent(id, t, payload) { this.each((c) => c.id === id, (s) => this.send(s, t, payload)); }

  handle(socket, client, msg) {
    if (!isObj(msg) || !isStr(msg.t, 30)) return;
    if (msg.t === 'hello') return this.hello(socket, client, msg);
    if (msg.t === 'ping' && isNum(msg.ts)) return this.send(socket, 'pong', { ts: msg.ts, serverTime: Date.now() });
    if (!client.role || !Object.hasOwn(MESSAGES, msg.t)) return;
    const [who, valid] = MESSAGES[msg.t];
    if (who !== 'all' && who !== client.role) return;
    if (!valid(msg)) return;
    const needsRoom = !['createClass', 'open', 'tunnel'].includes(msg.t);
    if (needsRoom && !this.room) return;
    this[`on_${msg.t}`](msg, client, socket);
  }

  // ---------- joining ----------

  hello(socket, client, msg) {
    if (client.role || !isStr(msg.clientId, 64) || !msg.clientId) return;
    const captionsSupported = msg.captionsSupported === true;
    if (msg.role === 'host') {
      if (!checkHostKey(this.hostKey, msg.hostKey)) {
        return this.send(socket, 'error', { code: 'bad-key', message: 'Wrong host key. Open the host link printed by the server.' });
      }
      Object.assign(client, { role: 'host', id: 'host' });
      this.room?.join({ clientId: msg.clientId, role: 'host', captionsSupported });
      this.send(socket, 'welcome', this.welcome(client));
      return this.broadcastState();
    }
    if (msg.role !== 'student') return;
    const fail = (code, message) => this.send(socket, 'error', { code, message });
    const bad = this.badCodes.get(client.ip);
    if (bad && Date.now() - bad.since > 60_000) this.badCodes.delete(client.ip);
    else if (bad && bad.count >= MAX_BAD_CODES) return fail('slow-down', 'Too many wrong codes. Wait a minute and try again.');
    if (!this.room) return fail('no-class', 'There is no class yet. Wait for your teacher to start it.');
    if (msg.code !== this.room.code) {
      const entry = this.badCodes.get(client.ip) || { count: 0, since: Date.now() };
      entry.count += 1;
      this.badCodes.set(client.ip, entry);
      return fail('bad-code', 'That class code is not right.');
    }
    try {
      const wasOffline = [...this.room.participants.values()].some((p) => p.clientId === msg.clientId && !p.online);
      const { participant, rejoined } = this.room.join({
        clientId: msg.clientId, name: isStr(msg.name, 100) ? msg.name : '', captionsSupported,
      });
      // A newer tab or a reconnection replaces the older socket.
      this.each((c) => c.id === participant.id, (other, c) => {
        c.role = null;
        c.id = null;
        this.send(other, 'error', { code: 'replaced', message: 'You joined from another tab or device.' });
        other.close(4001, 'replaced');
      });
      Object.assign(client, { role: 'student', id: participant.id });
      this.send(socket, 'welcome', this.welcome(client));
      this.broadcastState();
      if (!rejoined) this.toHosts('toast', { message: `${participant.name} joined the class` });
      if (!rejoined || wasOffline) this.log(`${participant.name} ${rejoined ? 'is back' : 'joined'}`);
    } catch (err) {
      if (!(err instanceof RoomError)) throw err;
      fail(err.code, err.message);
    }
  }

  welcome(client) {
    const host = client.role === 'host';
    const room = this.room;
    const full = room ? this.content.get(room.ref) : null;
    const index = this.content.index();
    if (!host) {
      index.courses = index.courses.filter((c) => c.id === full?.course);
      index.exams = [];
    }
    return {
      you: { id: client.id, role: client.role },
      mediaToken: room ? room.tokens[client.role] : null,
      room: room ? (host ? room.info() : { ref: this.studentRef(), locked: room.locked, openMic: room.openMic }) : null,
      participants: room ? room.publicParticipants() : [],
      index,
      content: !full ? null : host ? full : this.studentContent(full),
      activity: room?.activity ? this.activityPayload(host) : null,
      ...(room ? room.switches() : { captionsOn: false, headphones: false, chatOn: true }),
      media: room ? { ...room.media, now: Date.now() } : null,
      board: this.boardFor(client.role),
      chat: room ? room.chatFor(client.id) : [],
      transcript: host && room ? room.transcript : undefined,
      myPronunciation: !host && room ? this.myPronunciation(client.id) : undefined,
      tunnel: host ? this.tunnelView() : undefined,
      openMic: room?.openMic ?? false,
      ...(room ? this.breakoutView(client) : { breakouts: null }),
      urls: host && room ? this.urlsFor(room.code) : [],
      addresses: host ? this.addresses?.list() ?? [] : undefined,
      results: host && room ? room.results : undefined,
      myResults: !host && room ? this.myResults(client.id) : undefined,
      serverTime: Date.now(),
    };
  }

  /** Exams are only visible to students while the teacher runs them. */
  studentRef() { return this.room.ref.startsWith('exams/') ? null : this.room.ref; }

  studentContent(full) { return full.type === 'exam' ? null : stripForStudent(full); }

  broadcastState() {
    if (!this.room) return;
    const participants = this.room.publicParticipants();
    this.each(() => true, (socket, c) => {
      const room = c.role === 'host' ? this.room.info() : { ref: this.studentRef(), locked: this.room.locked, openMic: this.room.openMic };
      this.send(socket, 'state', { room, participants, openMic: this.room.openMic, ...this.room.switches(), ...this.breakoutView(c) });
    });
  }

  /** Breakout rooms as this client may see them, with the card attached to a student's own room. */
  breakoutView(client) {
    const { rooms, open, endsAt } = this.room.breakouts;
    const now = Date.now();
    if (client.role === 'host') return { breakouts: { rooms, open, endsAt, now } };
    const breakouts = { rooms: rooms.map(({ id, name, members }) => ({ id, name, members })), open, endsAt, now };
    const mine = open && this.room.breakout(this.room.participants.get(client.id)?.space);
    let breakoutActivity = null;
    if (mine?.activity) {
      const full = this.content.get(mine.activity.ref);
      const section = full?.sections?.find((s) => s.id === mine.activity.sectionId);
      if (section) {
        const { kind, ref, sectionId } = mine.activity;
        breakoutActivity = { kind, level: full.level, section: stripForStudent(section) };
        if (kind === 'pronunciation') {
          Object.assign(breakoutActivity, { id: `room:${ref}#${sectionId}`, items: this.pronunciationActivity(mine.activity)?.items || [] });
        }
      }
    }
    return { breakouts, breakoutActivity };
  }

  resync() {
    this.each(() => true, (socket, c) => this.send(socket, 'welcome', this.welcome(c)));
  }

  // ---------- class control ----------

  on_createClass(msg, client, socket) {
    if (this.room) return this.send(socket, 'toast', { message: 'End the current class first.' });
    if (!this.content.get(msg.ref)) return this.send(socket, 'toast', { message: 'That unit could not be loaded.' });
    this.room = new ClassRoom({ ref: msg.ref });
    this.badCodes.clear();
    this.room.join({ clientId: 'host', role: 'host' });
    this.room.board = this.storage.loadBoard?.(msg.ref) ?? this.room.board;
    this.resync();
  }

  on_setUnit(msg) {
    if (!this.content.get(msg.ref)) return;
    this.room.ref = msg.ref;
    this.room.activity = null;
    this.room.media = { audio: null, video: null };
    this.resync();
  }

  on_address(msg) {
    if (!this.addresses?.choose(msg.ip)) return;
    this.each((c) => c.role === 'host', (s) => this.send(s, 'urls', { urls: this.urlsFor(this.room.code), addresses: this.addresses.list() }));
  }

  on_lock(msg) {
    this.room.setLocked(msg.on);
    this.broadcastState();
  }

  on_end() {
    this.storage.scheduleSave(this.room);
    this.storage.flush();
    this.storage.exportCsv(this.room);
    this.storage.flushBoard?.();
    this.tunnel?.stop();
    this.room.end();
    this.room = null;
    this.each(() => true, (socket, c) => {
      this.send(socket, 'ended');
      if (c.role === 'student') {
        c.role = null;
        c.id = null;
      } else this.send(socket, 'welcome', this.welcome(c));
    });
  }

  on_kick(msg) {
    this.storage.scheduleSave(this.room);
    this.storage.flush();
    const name = this.room.participants.get(msg.id)?.name;
    if (this.room.board.writer === msg.id) {
      this.boardRelease();
      this.sendBoard();
    }
    if (!this.room.kick(msg.id)) return;
    this.log(`${name} was removed`);
    this.each((c) => c.id === msg.id, (socket, c) => {
      c.role = null;
      c.id = null;
      this.send(socket, 'kicked');
    });
    this.broadcastState();
  }

  on_floor(msg) {
    if (this.room.setFloor(msg.id, msg.give)) this.broadcastState();
  }

  on_mode(msg) {
    this.room.setOpenMic(msg.openMic);
    this.broadcastState();
  }

  on_mute(msg) {
    const muted = msg.muted !== false;
    if (!this.room.mute(msg.id, muted)) return;
    this.toStudent(msg.id, 'toast', { message: muted ? 'Your teacher turned your microphone off.' : 'Your teacher turned your microphone back on.' });
    this.broadcastState();
  }

  on_voiceBroadcast(msg) {
    this.room.setBroadcasting(msg.on);
    this.broadcastState();
  }

  on_breakout(msg, client, socket) {
    const room = this.room;
    const ops = {
      create: () => room.createBreakout(),
      remove: () => room.removeBreakout(msg.roomId),
      assign: () => room.assign(msg.studentId, msg.roomId || null),
      attach: () => {
        let activity = null;
        if (msg.attach) {
          const full = this.content.get(room.ref);
          const section = full?.sections?.find((s) => s.id === msg.attach.sectionId);
          const kind = { roleplay: 'roleplay', dialogue: 'pronunciation', vocab: 'pronunciation', pron: 'pronunciation' }[section?.type];
          if (!kind) return false;
          activity = { kind, ref: room.ref, sectionId: section.id, title: section.title || section.type };
        }
        return room.attach(msg.roomId, activity);
      },
      open: () => room.openBreakouts(msg.minutes || 0)
        || (this.send(socket, 'toast', { message: 'Put at least one student in a room first.' }), false),
      close: () => (room.closeBreakouts(), true),
      timer: () => (room.breakouts.open ? (room.setTimer(msg.minutes || 0), true) : false),
      join: () => Boolean(msg.roomId) && room.hostGo(msg.roomId),
      leave: () => room.hostGo(null),
      practise: () => room.practise(msg.studentId),
      broadcast: () => {
        const text = msg.text?.trim();
        if (text) this.each((c) => c.role === 'student', (s) => this.send(s, 'toast', { message: `Teacher: ${text}` }));
        return false;
      },
    };
    if (Object.hasOwn(ops, msg.op) && ops[msg.op]()) this.broadcastState();
  }

  on_hand(msg, client) {
    if (this.room.setHand(client.id, msg.up)) this.broadcastState();
  }

  on_mic(msg, client) {
    this.room.setMic(client.id, msg.on);
    this.broadcastState();
  }

  on_open(msg, client, socket) {
    const full = this.content.get(msg.ref);
    if (!full) return;
    if (client.role === 'student') {
      // Self-study: units of the class's course only, never exams.
      const current = this.room && this.content.get(this.room.ref);
      if (!current || full.type === 'exam' || full.course !== current.course) return;
    }
    this.send(socket, 'lesson', { content: client.role === 'host' ? full : stripForStudent(full) });
  }

  // ---------- activities ----------

  activityPayload(host) {
    const a = this.room.activity;
    const full = this.content.get(a.ref);
    const payload = { ...a };
    if (a.kind === 'blank' || !full) return payload;
    if (a.kind === 'pronunciation') return { ...payload, level: full.level };
    const body = a.kind === 'exam' ? full : full.sections.find((s) => s.id === a.sectionId);
    payload.level = full.level;
    payload[a.kind === 'exam' ? 'exam' : 'section'] = host ? body : stripForStudent(body, a.revealed);
    return payload;
  }

  broadcastActivity() {
    this.each(() => true, (socket, c) => {
      this.send(socket, 'activity', { activity: this.room.activity ? this.activityPayload(c.role === 'host') : null });
    });
  }

  on_activity(msg, client, socket) {
    const { kind, ref = this.room.ref, sectionId = null, timerMinutes = 0 } = msg.activity;
    let title = '';
    let exercises = [];
    let parts = null;
    let practice = null;
    if (kind === 'pronunciation') {
      practice = this.pronunciationActivity({ ref, sectionId, sentences: msg.activity.sentences });
      if (!practice) return this.send(socket, 'toast', { message: 'There is nothing to practise there.' });
      title = practice.title;
    } else if (kind !== 'blank') {
      const full = isStr(ref) ? this.content.get(ref) : null;
      if (!full || (kind === 'exam') !== (full.type === 'exam')) return;
      if (kind === 'exam') {
        title = full.title;
        parts = full.parts.map((p) => ({ title: p.title, points: p.points || 0 }));
      } else {
        const section = full.sections.find((s) => s.id === sectionId);
        if (!section) return;
        title = section.title || section.type;
      }
      if (kind !== 'section') exercises = exercisesOf(full, sectionId);
      if (kind === 'exercise' && !exercises.length) {
        return this.send(socket, 'toast', { message: 'That section has no exercise.' });
      }
    }
    // Something new on the students' screens replaces the whiteboard.
    if (this.room.board.shown) {
      this.room.board.shown = false;
      this.boardRelease();
      this.sendBoard();
      this.broadcastState();
    }
    const activity = this.room.setActivity({
      kind, ref, sectionId, title,
      timerMinutes: isNum(timerMinutes) && timerMinutes > 0 && timerMinutes <= 600 ? timerMinutes : 0,
    });
    if (practice) {
      activity.items = practice.items;
      this.room.pronunciationSheet({ activityId: activity.id, ref, title, items: practice.items });
      this.toHosts('results', { sheet: this.room.results[activity.id] });
    }
    if (exercises.length) {
      this.room.sheet({ activityId: activity.id, ref, kind, title, exercises, parts });
      this.toHosts('results', { sheet: this.room.results[activity.id] });
    }
    this.broadcastActivity();
  }

  /** What a student may see of their own result for one section. */
  studentResult(studentId, activityId, sectionId) {
    const sheet = this.room.results[activityId];
    const record = sheet?.students[studentId]?.[sectionId];
    if (!record) return null;
    // In an exam nothing is corrected on screen until the teacher reveals the answers.
    const showMarks = Boolean(sheet.revealed) || (record.final && sheet.kind !== 'exam');
    const full = this.content.get(sheet.ref);
    const exercise = full && findExercise(full, sectionId);
    const items = {};
    for (const [n, item] of Object.entries(record.items)) {
      items[n] = { given: item.given };
      if (!showMarks) continue;
      const key = exercise?.items.find((i) => String(i.n) === n);
      Object.assign(items[n], { status: item.status, gaps: item.gaps, answers: key?.answers, model: key?.model });
    }
    return { activityId, sectionId, final: record.final, marked: showMarks, items };
  }

  myResults(studentId) {
    const out = [];
    for (const sheet of Object.values(this.room.results)) {
      if (sheet.kind === 'pronunciation') continue;
      for (const sectionId of Object.keys(sheet.students[studentId] || {})) {
        const view = this.studentResult(studentId, sheet.activityId, sectionId);
        if (view) out.push({ ...view, title: sheet.title });
      }
    }
    return out;
  }

  publishSheet(activityId) {
    this.toHosts('results', { sheet: this.room.results[activityId] });
    this.storage.scheduleSave(this.room);
  }

  on_answer(msg, client, socket) {
    const { activityId, sectionId } = msg;
    const live = this.room.activity;
    const reject = (message) => this.send(socket, 'toast', { message });
    let ref;
    let kind;
    let title;
    let exercises;
    if (activityId.startsWith('self:')) {
      ref = activityId.slice(5);
      const full = this.content.get(ref);
      const current = this.content.get(this.room.ref);
      if (!full || full.type === 'exam' || full.course !== current?.course) return;
      if (live && ['exercise', 'exam'].includes(live.kind) && live.ref === ref && exercisesOf(full, live.sectionId).some((e) => e.exercise.id === sectionId)) {
        return reject('Your teacher is running this exercise now. Answer it in the “Now” tab.');
      }
      const exercise = findExercise(full, sectionId);
      if (!exercise) return;
      kind = 'self';
      title = `Self-study · ${full.title} · ${exercise.number ? `Exercise ${exercise.number}` : exercise.title}`;
      exercises = [{ exercise }];
    } else {
      if (!live || live.id !== activityId || !['exercise', 'exam'].includes(live.kind)) return reject('That activity is closed.');
      if (live.revealed.answers) return reject('The answers are already on screen.');
      if (live.endsAt && Date.now() > live.endsAt + 15_000) return reject('Time is up.');
      ({ ref, kind, title } = live);
      const full = this.content.get(ref);
      exercises = full ? exercisesOf(full, live.sectionId) : [];
    }
    const target = exercises.find((e) => e.exercise.id === sectionId);
    if (!target) return;
    this.room.sheet({ activityId, ref, kind, title, exercises });
    const record = this.room.submit({
      studentId: client.id, activityId, exercise: target.exercise, answers: msg.answers, final: msg.final,
    });
    if (!record) return;
    if (msg.final) this.send(socket, 'graded', { ...this.studentResult(client.id, activityId, sectionId), title });
    this.publishSheet(activityId);
  }

  on_reveal(msg) {
    if (!this.room.reveal(msg.activityId, msg.what)) return;
    this.broadcastActivity();
    if (msg.what !== 'answers') return;
    this.each((c) => c.role === 'student', (socket, c) => {
      for (const result of this.myResults(c.id)) {
        if (result.activityId === msg.activityId) this.send(socket, 'graded', result);
      }
    });
  }

  on_override(msg) {
    const column = this.room.results[msg.activityId]?.columns.find((c) => c.sectionId === msg.sectionId && String(c.n) === String(msg.n));
    if (!column || !this.room.override({ ...msg, n: column.n })) return;
    const view = this.studentResult(msg.studentId, msg.activityId, msg.sectionId);
    if (view?.marked) this.toStudent(msg.studentId, 'graded', { ...view, title: this.room.results[msg.activityId].title });
    this.publishSheet(msg.activityId);
  }

  on_score(msg) {
    if (this.room.setScore(msg)) this.publishSheet(msg.activityId);
  }
}

Object.assign(Hub.prototype, features, boardHandlers);
