import test from 'node:test';
import assert from 'node:assert/strict';
import { ClassRoom, RoomError } from '../server/room.js';

const setup = () => {
  let time = 1000;
  const room = new ClassRoom({ ref: 'course1/a1/a1-01', now: () => (time += 10) });
  room.join({ clientId: 'h', role: 'host' });
  const join = (clientId, name) => room.join({ clientId, name }).participant;
  return { room, join, ana: join('c1', 'Ana'), ben: join('c2', 'Ben') };
};
const code = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof RoomError); return e.code; } return null; };

test('create and join', () => {
  const { room, ana, ben, join } = setup();
  assert.match(room.code, /^\d{4}$/);
  assert.notEqual(ana.shortId, ben.shortId);
  assert.equal(code(() => join('c3', 'ANA')), 'name-taken');
  assert.equal(code(() => join('c3', 'Teacher')), 'name-taken');
  assert.equal(code(() => join('c3', '   ')), 'no-name');
  assert.ok(room.publicParticipants().every((p) => !('clientId' in p)), 'clientId stays secret');
});

test('lock, reconnect, kick and end', () => {
  const { room, ana, join } = setup();
  room.setHand(ana.id, true);
  room.disconnect(ana.id);
  assert.equal(ana.online, false);
  room.setLocked(true);
  assert.equal(code(() => join('c9', 'Zoe')), 'locked');
  const back = room.join({ clientId: 'c1', name: 'Ana' });
  assert.ok(back.rejoined);
  assert.equal(back.participant.id, ana.id);
  assert.equal(back.participant.handRaised, true, 'state survives a reconnection');
  assert.equal(room.kick('host'), false);
  assert.equal(room.kick(ana.id), true);
  assert.equal(code(() => join('c1', 'Ana')), 'locked');
  room.end();
  assert.equal(code(() => join('c2', 'Ben')), 'ended');
});

test('raise-hand queue and floor', () => {
  const { room, ana, ben } = setup();
  room.setHand(ben.id, true);
  room.setHand(ana.id, true);
  assert.deepEqual(room.queue().map((p) => p.name), ['Ben', 'Ana']);
  assert.equal(room.setHand(ben.id, true), false, 'raising again keeps the place');
  assert.equal(room.maySpeak(ben.id), false);
  assert.equal(room.setMic(ben.id, true), false);
  room.setFloor(ben.id, true);
  assert.equal(ben.handRaised, false);
  assert.equal(room.setHand(ben.id, true), false);
  assert.deepEqual(room.queue().map((p) => p.name), ['Ana']);
  assert.equal(room.setMic(ben.id, true), true);
  room.setFloor(ben.id, false);
  assert.equal(ben.micOn, false);
  room.setHand(ana.id, false);
  assert.equal(room.queue().length, 0);
});

test('open mic and mute', () => {
  const { room, ana } = setup();
  assert.equal(room.maySpeak('host'), true);
  room.setOpenMic(true);
  assert.equal(room.setMic(ana.id, true), true);
  room.setOpenMic(false);
  assert.equal(ana.micOn, false);
  room.setFloor(ana.id, true);
  room.setMic(ana.id, true);
  room.mute(ana.id);
  assert.deepEqual([ana.micOn, ana.hasFloor], [false, false]);
});

const exercise = { id: 'ex-1', kind: 'gap', grading: 'auto', items: [{ n: 1, prompt: '___', answers: ['am'] }, { n: 2, prompt: '___', answers: ['is'] }] };

test('submissions, overrides and reveal', () => {
  const { room, ana } = setup();
  const activity = room.setActivity({ kind: 'exercise', sectionId: 'ex-1' });
  const activityId = activity.id;
  room.sheet({ activityId, ref: room.ref, kind: 'exercise', title: 'Ex', exercises: [{ exercise }] });
  assert.equal(room.results[activityId].columns.length, 2);
  const draft = room.submit({ studentId: ana.id, activityId, exercise, answers: { 1: 'am' }, final: false });
  assert.deepEqual(Object.keys(draft.items), ['1']);
  const final = room.submit({ studentId: ana.id, activityId, exercise, answers: { 1: 'am' }, final: true });
  assert.deepEqual([final.items[1].status, final.items[2].status], ['correct', 'wrong']);
  assert.equal(room.submit({ studentId: ana.id, activityId, exercise, answers: { 2: 'is' }, final: true }), null, 'locked after submitting');
  room.override({ studentId: ana.id, activityId, sectionId: 'ex-1', n: 2, status: 'correct' });
  assert.equal(final.items[2].status, 'correct');
  assert.equal(room.override({ studentId: ana.id, activityId, sectionId: 'ex-1', n: 9, status: 'correct' }), null);
  assert.equal(room.reveal('other', 'answers'), false);
  assert.equal(room.reveal(activityId, 'answers'), true);
  assert.equal(room.activity.revealed.answers, true);
  assert.equal(room.results[activityId].revealed, true);
});

test('self-study can be repeated', () => {
  const { room, ana } = setup();
  const activityId = `self:${room.ref}`;
  room.sheet({ activityId, ref: room.ref, kind: 'self', title: 'Self', exercises: [{ exercise }] });
  room.submit({ studentId: ana.id, activityId, exercise, answers: { 1: 'no' }, final: true });
  const again = room.submit({ studentId: ana.id, activityId, exercise, answers: { 1: 'am' }, final: true });
  assert.equal(again.items[1].status, 'correct');
  assert.equal(again.items[2].status, 'wrong');
});

test('breakout rooms: assign, open, move, reconnect and close', () => {
  const { room, ana, ben } = setup();
  const r1 = room.createBreakout();
  const r2 = room.createBreakout();
  assert.deepEqual([r1.name, r2.name], ['Room 1', 'Room 2']);
  assert.equal(room.openBreakouts(), false, 'empty rooms cannot be opened');
  assert.equal(room.assign(ana.id, 'nope'), false);
  assert.equal(room.assign('host', r1.id), false);
  room.assign(ana.id, r1.id);
  assert.equal(ana.space, 'main', 'nobody moves before the rooms open');
  assert.equal(room.hostGo(r1.id), false);
  room.setFloor(ana.id, true);
  assert.equal(room.openBreakouts(5), true);
  assert.deepEqual([ana.space, ana.hasFloor, ben.space], [r1.id, false, 'main']);
  assert.ok(room.breakouts.endsAt > 0);
  assert.equal(room.maySpeak(ana.id), true);

  room.disconnect(ana.id);
  assert.equal(room.join({ clientId: 'c1', name: 'Ana' }).participant.space, r1.id, 'still in the room after reconnecting');

  room.assign(ana.id, r2.id);
  assert.deepEqual([ana.space, r1.members, r2.members], [r2.id, [], [ana.id]]);
  room.hostGo(r2.id);
  assert.equal(room.participants.get('host').space, r2.id);
  room.removeBreakout(r2.id);
  assert.deepEqual([ana.space, room.participants.get('host').space], ['main', 'main']);

  room.assign(ben.id, r1.id);
  room.closeBreakouts();
  assert.deepEqual([ben.space, room.breakouts.open, room.breakouts.endsAt], ['main', false, null]);
  assert.deepEqual(r1.members, [ben.id], 'the plan is kept for next time');
  assert.equal(room.maySpeak(ben.id), false);
  room.kick(ben.id);
  assert.deepEqual(r1.members, []);
});

test('1-to-1 practice creates a room, moves the student and the teacher', () => {
  const { room, ana, ben } = setup();
  const r = room.practise(ana.id);
  assert.deepEqual([r.members, ana.space, room.participants.get('host').space, ben.space], [[ana.id], r.id, r.id, 'main']);
  assert.equal(room.practise(ana.id).id, r.id, 'the same room is reused');
  assert.equal(room.practise('host'), null);
});
