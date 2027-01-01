import test from 'node:test';
import assert from 'node:assert/strict';
import { inAppBrowser, blockedHelp, browserAdvice, SAFARI_ADVICE, BRAVE_ADVICE, createMicWatch, micStatus } from '../public/shared/mic-state.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/17.0 Mobile/15E148 Safari/604.1`;
const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

test('in-app browsers are recognised', () => {
  for (const ua of [`${ANDROID} Instagram 300.0`, `${SAFARI} [FBAN/FBIOS]`, `${IPHONE} Mobile/15E148`, `${ANDROID} musical_ly_2023`]) {
    assert.equal(inAppBrowser(ua), true, ua);
  }
  for (const ua of [SAFARI, ANDROID, `${IPHONE} CriOS/126.0 Mobile/15E148 Safari/604.1`]) assert.equal(inAppBrowser(ua), false, ua);
  assert.match(blockedHelp(SAFARI), /iPhone/);
  assert.match(blockedHelp(ANDROID), /Android/);
});

test('silence watch: tap if no sound ever comes, one restart if sound stops', () => {
  const watch = createMicWatch();
  watch.start(0);
  assert.equal(watch.check(1000), 'wait');
  watch.sample(0, 1200);
  assert.equal(watch.check(1600), 'tap');
  watch.sample(0.01, 1700);
  assert.equal(watch.check(3000), 'ok');
  assert.equal(watch.check(3800), 'restart');
  watch.start(3800, { fresh: false });
  watch.sample(0.01, 3900);
  assert.equal(watch.check(6000), 'tap', 'only one automatic restart');
  watch.start(6000);
  watch.sample(0.01, 6100);
  assert.equal(watch.check(8200), 'restart');
});

test('the status line', () => {
  const on = { may: true };
  assert.equal(micStatus({}), 'Listening');
  assert.equal(micStatus({ handRaised: true }), 'Hand raised');
  assert.equal(micStatus({ ...on, pending: true }), 'Waiting for permission…');
  assert.equal(micStatus({ ...on, needsTap: true }), 'Tap to turn on');
  assert.equal(micStatus({ ...on, live: true }), 'Microphone on');
  assert.equal(micStatus({ ...on, blocked: true, needsTap: true }), 'Blocked');
  assert.equal(micStatus({ ...on, selfMuted: true }), 'Microphone off');
  assert.equal(micStatus({ mutedByTeacher: true, live: true }), 'Muted by your teacher');
});

test('Brave and non-Safari iPhone browsers are told what to use', () => {
  assert.equal(browserAdvice(SAFARI), null);
  assert.equal(browserAdvice(ANDROID), null);
  assert.equal(browserAdvice(SAFARI, { brave: true }), BRAVE_ADVICE);
  assert.equal(browserAdvice(ANDROID, { brave: true }), BRAVE_ADVICE);
  assert.equal(browserAdvice(SAFARI, { hasMedia: false }), SAFARI_ADVICE);
  for (const id of ['CriOS/126.0', 'FxiOS/127', 'EdgiOS/126', 'OPiOS/16']) assert.equal(browserAdvice(`${IPHONE} ${id} Safari/604.1`), SAFARI_ADVICE);
  assert.equal(browserAdvice(`${IPHONE} Mobile/15E148`), SAFARI_ADVICE);
});
