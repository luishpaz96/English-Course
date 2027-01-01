// The class session state machine (SPEC §3, §5, §7). Pure: no sockets, no files.
import { gradeItem, scorePronunciation } from './grading.js';
import { newToken } from './access.js';
import { newBoard } from '../public/shared/board-state.js';

export const STATUSES = ['correct', 'close', 'wrong', 'pending'];

export class RoomError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const randomCode = () => String(Math.floor(1000 + Math.random() * 9000));

const RESERVED = /^(__proto__|prototype|constructor)$/i; // unsafe as keys in the saved results
const cleanName = (name) => {
  const clean = String(name ?? '').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30);
  return RESERVED.test(clean) ? '' : clean;
};

export class ClassRoom {
  constructor({ code = randomCode(), ref, now = Date.now } = {}) {
    this.code = code;
    this.ref = ref;
    this.tokens = { host: newToken(), student: newToken() }; // for fetching recordings
    this.now = now;
    this.locked = false;
    this.ended = false;
    this.openMic = false;
    this.activity = null;
    this.participants = new Map();
    this.formerNames = new Map(); // removed students, so saved results keep their names
    this.results = {}; // activityId -> result sheet
    this.nextShortId = 1;
    this.activityCounter = 0;
    this.breakouts = { rooms: [], open: false, endsAt: null };
    this.roomCounter = 0;
    this.captionsOn = false;
    this.transcript = [];
    this.headphones = false;
    this.chatOn = true;
    this.chat = [];
    this.chatCounter = 0;
    this.media = { audio: null, video: null };
    this.board = newBoard();
    this.boardFloor = false; // the floor was given together with the board
  }

  // ---------- people ----------

  createParticipant(id, shortId, clientId, name, role) {
    const p = {
      id, shortId, clientId, name, role,
      online: true, micOn: false, handRaised: false, handTime: null, hasFloor: false,
      space: 'main', speaking: 0, muted: false, broadcasting: false, captionsSupported: false, lastSeen: this.now(),
    };
    this.participants.set(id, p);
    return p;
  }

  join({ clientId, name, role = 'student', captionsSupported = false }) {
    if (this.ended) throw new RoomError('ended', 'This class has ended.');
    if (role === 'host') {
      const host = this.participants.get('host')
        ?? this.createParticipant('host', this.nextShortId++, clientId, 'Teacher', 'host');
      Object.assign(host, { online: true, clientId, captionsSupported, lastSeen: this.now() });
      return { participant: host, rejoined: true };
    }

    const existing = [...this.participants.values()].find((p) => p.role === 'student' && p.clientId === clientId);
    const wanted = cleanName(name) || existing?.name;
    if (!wanted) throw new RoomError('no-name', 'Please type your name.');
    const taken = wanted.toLowerCase() === 'teacher' || [...this.participants.values()]
      .some((p) => p !== existing && p.name.toLowerCase() === wanted.toLowerCase());
    if (taken) throw new RoomError('name-taken', `The name “${wanted}” is already used in this class.`);

    if (existing) {
      Object.assign(existing, { name: wanted, online: true, captionsSupported, lastSeen: this.now() });
      return { participant: existing, rejoined: true };
    }
    if (this.locked) throw new RoomError('locked', 'The class is locked. Ask your teacher to unlock it.');
    if (this.participants.size >= 100) throw new RoomError('full', 'The class is full.');
    const shortId = this.nextShortId++;
    const p = this.createParticipant(`s${shortId}`, shortId, clientId, wanted, 'student');
    p.captionsSupported = captionsSupported;
    return { participant: p, rejoined: false };
  }

  disconnect(id) {
    const p = this.participants.get(id);
    if (!p) return;
    Object.assign(p, { online: false, micOn: false, broadcasting: false, speaking: 0, lastSeen: this.now() });
  }

  student(id) {
    const p = this.participants.get(id);
    return p && p.role === 'student' ? p : null;
  }

  kick(id) {
    const p = this.student(id);
    if (!p) return false;
    this.formerNames.set(id, p.name);
    for (const r of this.breakouts.rooms) r.members = r.members.filter((m) => m !== id);
    this.participants.delete(id);
    return true;
  }

  setLocked(on) { this.locked = Boolean(on); }

  end() {
    this.ended = true;
    this.activity = null;
  }

  // ---------- hands, floor, microphones ----------

  setHand(id, up) {
    const p = this.student(id);
    if (!p || (up && (p.hasFloor || p.handRaised))) return false;
    p.handRaised = Boolean(up);
    p.handTime = up ? this.now() : null;
    return true;
  }

  queue() {
    return [...this.participants.values()].filter((p) => p.handRaised).sort((a, b) => a.handTime - b.handTime);
  }

  setFloor(id, give) {
    const p = this.student(id);
    if (!p) return false;
    p.hasFloor = Boolean(give);
    if (give) Object.assign(p, { handRaised: false, handTime: null, muted: false });
    else if (!this.maySpeak(id)) p.micOn = false;
    return true;
  }

  maySpeak(id) {
    const p = this.participants.get(id);
    if (!p) return false;
    if (p.role === 'host') return true;
    return !p.muted && (p.space !== 'main' || p.hasFloor || this.openMic);
  }

  setOpenMic(on) {
    this.openMic = Boolean(on);
    for (const p of this.participants.values()) {
      p.muted = false;
      if (!this.maySpeak(p.id)) p.micOn = false;
    }
  }

  setMic(id, on) {
    const p = this.participants.get(id);
    if (!p) return false;
    p.micOn = Boolean(on) && this.maySpeak(id);
    return p.micOn === Boolean(on);
  }

  mute(id, muted = true) {
    const p = this.student(id);
    if (!p) return false;
    p.muted = Boolean(muted);
    if (p.muted) Object.assign(p, { micOn: false, hasFloor: false });
    return true;
  }

  // ---------- breakout rooms (SPEC §8) ----------

  breakout(id) { return this.breakouts.rooms.find((r) => r.id === id) || null; }

  createBreakout() {
    if (this.breakouts.rooms.length >= 20) return null;
    let number = 1;
    while (this.breakouts.rooms.some((r) => r.number === number)) number += 1;
    const r = { id: `r${++this.roomCounter}`, number, name: `Room ${number}`, members: [], activity: null };
    this.breakouts.rooms.push(r);
    this.breakouts.rooms.sort((a, b) => a.number - b.number);
    return r;
  }

  /** Move a participant between spaces; leaving a space always switches the microphone off. */
  move(p, space) {
    if (p.space === space) return;
    Object.assign(p, { space, micOn: false, muted: false });
    if (p.role === 'student') p.hasFloor = false;
  }

  assign(studentId, roomId = null) {
    const p = this.student(studentId);
    const target = roomId ? this.breakout(roomId) : null;
    if (!p || (roomId && !target)) return false;
    for (const r of this.breakouts.rooms) r.members = r.members.filter((m) => m !== studentId);
    target?.members.push(studentId);
    if (this.breakouts.open) this.move(p, target ? target.id : 'main');
    return true;
  }

  attach(roomId, activity) {
    const r = this.breakout(roomId);
    if (!r) return false;
    r.activity = activity;
    return true;
  }

  removeBreakout(roomId) {
    const r = this.breakout(roomId);
    if (!r) return false;
    for (const p of this.participants.values()) if (p.space === roomId) this.move(p, 'main');
    this.breakouts.rooms = this.breakouts.rooms.filter((x) => x !== r);
    if (!this.breakouts.rooms.length) Object.assign(this.breakouts, { open: false, endsAt: null });
    return true;
  }

  setTimer(minutes) {
    this.breakouts.endsAt = minutes > 0 ? this.now() + minutes * 60_000 : null;
  }

  openBreakouts(minutes = 0) {
    const used = this.breakouts.rooms.filter((r) => r.members.length);
    if (!used.length) return false;
    this.breakouts.open = true;
    this.setTimer(minutes);
    for (const r of used) for (const id of r.members) this.move(this.participants.get(id), r.id);
    return true;
  }

  closeBreakouts() {
    Object.assign(this.breakouts, { open: false, endsAt: null });
    for (const p of this.participants.values()) {
      this.move(p, 'main');
      p.broadcasting = false;
    }
  }

  /** The teacher walks into a room, or back to the main room (roomId null). */
  hostGo(roomId = null) {
    const host = this.participants.get('host');
    if (!host || (roomId && !(this.breakouts.open && this.breakout(roomId)))) return false;
    const micOn = host.micOn;
    this.move(host, roomId || 'main');
    host.micOn = micOn;
    return true;
  }

  /** One student: put them in their own room and join them there. */
  practise(studentId) {
    if (!this.student(studentId)) return null;
    let r = this.breakouts.rooms.find((x) => x.members.length === 1 && x.members[0] === studentId)
      || this.breakouts.rooms.find((x) => !x.members.length)
      || this.createBreakout();
    if (!r) return null;
    this.assign(studentId, r.id);
    this.breakouts.open = true;
    this.move(this.participants.get(studentId), r.id);
    this.hostGo(r.id);
    return r;
  }

  setBroadcasting(on) {
    const host = this.participants.get('host');
    if (host) host.broadcasting = Boolean(on);
  }

  /** What other clients may know (never the clientId: it is the reconnection secret). */
  publicParticipants() {
    return [...this.participants.values()].map(({ clientId, ...rest }) => rest);
  }

  info() {
    return { code: this.code, ref: this.ref, locked: this.locked, openMic: this.openMic, ...this.switches() };
  }

  switches() {
    return { captionsOn: this.captionsOn, headphones: this.headphones, chatOn: this.chatOn };
  }

  // ---------- captions and chat ----------

  /**
   * Relay a caption: who receives it, and the transcript entry if it is final.
   * Same space as the speaker, plus always the teacher.
   */
  caption(id, text, final) {
    const p = this.participants.get(id);
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!this.captionsOn || !p || !clean) return null;
    // The teacher's last words often arrive just after the Talk button is released.
    if (p.role !== 'host' && !this.maySpeak(id)) return null;
    const everywhere = p.role === 'host' && p.broadcasting;
    const to = [...this.participants.values()]
      .filter((x) => x.online && (everywhere || x.role === 'host' || x.space === p.space))
      .map((x) => x.id);
    const caption = { from: id, name: p.name, text: clean, final: Boolean(final), space: p.space };
    let entry = null;
    if (final) {
      entry = { time: this.now(), name: p.name, text: clean, space: p.space };
      this.transcript.push(entry);
      if (this.transcript.length > 5000) this.transcript.shift();
    }
    return { caption, to, entry };
  }

  /** May this participant read this message? */
  canRead(id, message) {
    const p = this.participants.get(id);
    if (!p) return false;
    if (p.role === 'host' || message.from === id) return true;
    if (message.scope === 'private') return message.toId === id;
    return message.scope === 'class' || message.scope === p.space;
  }

  /**
   * Students write to the class (or their breakout room) or privately to the teacher.
   * The teacher writes to the class, to a room, or privately to one student.
   */
  postChat(id, { text, to = null }) {
    const p = this.participants.get(id);
    const clean = String(text ?? '').replace(/[^\P{C}\n]/gu, '').trim().slice(0, 500);
    if (!p || !clean) return null;
    let scope = p.space === 'main' ? 'class' : p.space;
    let toId = null;
    if (p.role === 'host') {
      if (to === 'class') scope = 'class';
      else if (to && this.student(to)) [scope, toId] = ['private', to];
      else if (to) return null;
    } else {
      if (!this.chatOn) return null;
      if (to === 'host') [scope, toId] = ['private', 'host'];
    }
    const message = { id: ++this.chatCounter, from: id, name: p.name, text: clean, scope, toId, time: this.now() };
    this.chat.push(message);
    if (this.chat.length > 300) this.chat.shift();
    return message;
  }

  deleteChat(messageId) {
    const before = this.chat.length;
    this.chat = this.chat.filter((m) => m.id !== messageId);
    return this.chat.length !== before;
  }

  chatFor(id) { return this.chat.filter((m) => this.canRead(id, m)); }

  // ---------- pronunciation ----------

  pronunciationSheet({ activityId, ref, title, items }) {
    return (this.results[activityId] ??= {
      activityId, ref, kind: 'pronunciation', title, items, columns: [], students: {}, scores: {},
    });
  }

  /** The server scores what was heard itself: it never takes a score from the client. */
  pronounce({ studentId, activityId, itemId, alternatives }) {
    const sheet = this.results[activityId];
    const item = sheet?.items?.find((i) => i.itemId === itemId);
    if (!item || !this.student(studentId)) return null;
    const result = scorePronunciation(item.text, alternatives);
    const mine = (sheet.students[studentId] ??= {});
    const previous = mine[itemId];
    mine[itemId] = {
      last: result.score,
      best: Math.max(result.score, previous?.best ?? 0),
      attempts: (previous?.attempts ?? 0) + 1,
      heard: result.heard,
      words: result.words,
    };
    return mine[itemId];
  }

  // ---------- activities and results ----------

  setActivity({ kind, ref = this.ref, sectionId = null, title = '', timerMinutes = 0 }) {
    const id = `a${this.now().toString(36)}-${++this.activityCounter}`;
    this.activity = {
      id, kind, ref, sectionId, title,
      revealed: { answers: false, script: false },
      endsAt: timerMinutes > 0 ? this.now() + timerMinutes * 60_000 : null,
    };
    return this.activity;
  }

  reveal(activityId, what) {
    if (this.activity?.id !== activityId || !['answers', 'script'].includes(what)) return false;
    this.activity.revealed[what] = true;
    // Remembered on the sheet, so marks stay visible after the next activity starts.
    if (what === 'answers' && this.results[activityId]) this.results[activityId].revealed = true;
    return true;
  }

  /** Make sure a result sheet exists with one column per item. */
  sheet({ activityId, ref, kind, title, exercises = [], parts = null }) {
    const sheet = (this.results[activityId] ??= {
      activityId, ref, kind, title, parts, columns: [], students: {}, scores: {},
    });
    for (const { exercise, part = null } of exercises) {
      for (const item of exercise.items) {
        if (!sheet.columns.some((c) => c.sectionId === exercise.id && c.n === item.n)) {
          const manual = exercise.grading === 'teacher' || exercise.kind === 'open';
          sheet.columns.push({ sectionId: exercise.id, n: item.n, part, manual });
        }
      }
    }
    return sheet;
  }

  record(activityId, studentId, sectionId) {
    const sheet = this.results[activityId];
    const sections = (sheet.students[studentId] ??= {});
    return (sections[sectionId] ??= { final: false, items: {} });
  }

  /**
   * Grade what a student sent. A draft (final:false) only updates the teacher's grid;
   * a final submission also grades the unanswered items and locks the section.
   */
  submit({ studentId, activityId, exercise, answers, final }) {
    const record = this.record(activityId, studentId, exercise.id);
    const selfStudy = activityId.startsWith('self:');
    if (record.final && !selfStudy) return null;
    if (selfStudy && record.final) record.items = {};
    for (const item of exercise.items) {
      const has = Object.prototype.hasOwnProperty.call(answers, item.n);
      const value = has ? answers[item.n] : record.items[item.n]?.given;
      const answered = Array.isArray(value) ? value.some((v) => v !== '') : Boolean(value);
      const previous = record.items[item.n];
      if (previous?.overridden && JSON.stringify(previous.given) === JSON.stringify(value ?? '')) continue;
      if (!answered && !final) {
        if (has) delete record.items[item.n];
        continue;
      }
      record.items[item.n] = { given: value ?? '', ...gradeItem(item, value ?? '', exercise) };
    }
    record.final = Boolean(final);
    return record;
  }

  override({ studentId, activityId, sectionId, n, status }) {
    const sheet = this.results[activityId];
    if (!sheet || !this.student(studentId) || !STATUSES.includes(status)) return null;
    if (!sheet.columns.some((c) => c.sectionId === sectionId && c.n === n)) return null;
    const record = this.record(activityId, studentId, sectionId);
    record.items[n] = { given: record.items[n]?.given ?? '', status, overridden: true };
    return record;
  }

  setScore({ studentId, activityId, part, points }) {
    const sheet = this.results[activityId];
    if (!sheet || !this.student(studentId)) return false;
    (sheet.scores[studentId] ??= {})[part] = points;
    return true;
  }
}
