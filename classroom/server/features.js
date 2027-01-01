// Message handlers for captions, chat, media, pronunciation, the online link and export.
// They are mixed into the Hub (ws.js), so `this` is the hub.
import { audioCommand, sharedLink } from './media.js';
import { practiceItems, PRACTICE_TYPES } from './pron-items.js';
import { resultsCsv } from './export.js';
import { today } from './storage.js';

export const features = {
  on_captions(msg) {
    this.room.captionsOn = msg.on;
    this.broadcastState();
  },

  on_caption(msg, client) {
    if (!client.captionLimit()) return;
    const relayed = this.room.caption(client.id, msg.text, msg.final);
    if (!relayed) return;
    const to = new Set(relayed.to);
    this.each((c) => to.has(c.id), (socket) => this.send(socket, 'caption', relayed.caption));
    if (relayed.entry) this.storage.transcript(this.room, relayed.entry);
  },

  on_headphones(msg) {
    this.room.headphones = msg.on;
    this.broadcastState();
  },

  on_chat(msg, client, socket) {
    if (!client.chatLimit()) return this.send(socket, 'toast', { message: 'Slow down a little.' });
    const message = this.room.postChat(client.id, msg);
    if (!message) {
      if (client.role === 'student' && !this.room.chatOn) this.send(socket, 'toast', { message: 'Your teacher has turned the chat off.' });
      return;
    }
    this.each((c) => this.room.canRead(c.id, message), (s) => this.send(s, 'chat', { message }));
  },

  on_chatToggle(msg) {
    this.room.chatOn = msg.on;
    this.broadcastState();
  },

  on_chatDelete(msg) {
    if (this.room.deleteChat(msg.id)) this.each(() => true, (s) => this.send(s, 'chatDelete', { id: msg.id }));
  },

  // ---------- shared media ----------

  sendMedia() {
    this.each(() => true, (s) => this.send(s, 'media', { ...this.room.media, now: Date.now() }));
  },

  /** Find the recording the teacher asked for. The address always comes from the content. */
  track({ ref, sectionId, part }) {
    const full = this.content.get(ref || this.room.ref);
    if (!full) return null;
    const source = full.type === 'exam' ? full.parts[part] : full.sections.find((s) => s.id === sectionId);
    if (!source?.audio || /^[a-z]+:|^\/\//i.test(source.audio)) return null;
    return { src: `/${source.audio.replace(/^\/+/, '')}`, title: source.title || 'Listening' };
  },

  on_media(msg, client, socket) {
    const media = this.room.media;
    if (msg.kind === 'audio') {
      let track = null;
      if (msg.op === 'play' && (msg.sectionId !== undefined || msg.part !== undefined)) {
        track = this.track(msg);
        if (!track) return this.send(socket, 'toast', { message: 'There is no recording for that yet.' });
      }
      media.audio = audioCommand(media.audio, msg, track, Date.now());
    } else if (msg.op === 'share') {
      const shared = sharedLink(msg.url, msg.title);
      if (!shared) return this.send(socket, 'toast', { message: 'That is not a web link.' });
      media.video = shared;
    } else if (msg.op === 'seek' && media.video?.kind === 'youtube') {
      Object.assign(media.video, { at: Math.max(0, msg.at || 0), nonce: media.video.nonce + 1 });
    } else if (msg.op === 'stop') media.video = null;
    else return;
    this.sendMedia();
  },

  // ---------- pronunciation ----------

  /** Items for a pushed activity: from a section of the unit, or sentences the teacher typed. */
  pronunciationActivity({ ref, sectionId, sentences }) {
    const full = this.content.get(ref);
    if (!full || full.type === 'exam') return null;
    const section = sectionId ? full.sections.find((s) => s.id === sectionId) : null;
    if (!sentences && !PRACTICE_TYPES.includes(section?.type)) return null;
    const items = practiceItems(section, sentences);
    if (!items.length) return null;
    return { items, title: `Pronunciation · ${sentences ? 'Your teacher’s sentences' : section.title || section.type}` };
  },

  on_pron(msg, client, socket) {
    const live = this.room.activity;
    let sheet = this.room.results[msg.activityId];
    if (msg.activityId.startsWith('room:')) {
      // Practice inside a breakout room: only for the card attached to the student's own room.
      const mine = this.room.breakouts.open && this.room.breakout(this.room.participants.get(client.id).space);
      const a = mine?.activity;
      if (a?.kind !== 'pronunciation' || msg.activityId !== `room:${a.ref}#${a.sectionId}`) return;
      const made = this.pronunciationActivity(a);
      if (!made) return;
      sheet = this.room.pronunciationSheet({ activityId: msg.activityId, ref: a.ref, ...made });
    } else if (live?.id !== msg.activityId || live.kind !== 'pronunciation') {
      return this.send(socket, 'toast', { message: 'That activity is closed.' });
    }
    const result = this.room.pronounce({ studentId: client.id, activityId: sheet.activityId, itemId: msg.itemId, alternatives: msg.alternatives });
    if (!result) return;
    this.send(socket, 'pronResult', { activityId: sheet.activityId, itemId: msg.itemId, result });
    this.publishSheet(sheet.activityId);
  },

  myPronunciation(studentId) {
    return Object.values(this.room.results)
      .filter((s) => s.kind === 'pronunciation' && s.students[studentId])
      .map((s) => ({ activityId: s.activityId, title: s.title, items: s.students[studentId] }));
  },

  // ---------- online class and export ----------

  on_tunnel(msg) {
    if (!this.tunnel) return;
    if (msg.on) this.tunnel.start();
    else this.tunnel.stop();
  },

  tunnelChanged(status) {
    this.each((c) => c.role === 'host', (s) => this.send(s, 'tunnel', this.tunnelView(status)));
  },

  tunnelView(status = this.tunnel?.status) {
    if (!status) return { state: 'off', url: '', message: '' };
    return { ...status, url: status.url && this.room ? `${status.url}/?code=${this.room.code}` : status.url };
  },

  on_export(msg, client, socket) {
    const date = today();
    this.send(socket, 'file', { name: `results-${date}-${this.room.code}.csv`, type: 'text/csv', content: resultsCsv(this.room, date) });
  },
};

