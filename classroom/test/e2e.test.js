import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Playwright is not a dependency of the app: without it (e.g. on the teacher's PC) these tests are skipped.
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
const root = path.join(import.meta.dirname, '..');

function startServer(dataDir, content = path.join(root, 'test', 'fixtures', 'content')) {
  const child = spawn(process.execPath, [path.join(root, 'server', 'index.js')], {
    env: { ...process.env, PORT: '0', HTTPS_PORT: '0', NO_OPEN: '1', DATA_DIR: dataDir, CONTENT_DIR: content },
  });
  let out = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start:\n${out}`)), 20_000);
    child.stderr.on('data', (d) => { out += d; });
    child.stdout.on('data', (d) => {
      out += d;
      const hostUrl = /http:\/\/localhost:\d+\/host\?key=\S+/.exec(out)?.[0];
      const httpsPort = /https:\/\/[^\s:]+:(\d+)\//.exec(out)?.[1];
      if (hostUrl && httpsPort) {
        clearTimeout(timer);
        resolve({ child, hostUrl, studentUrl: `https://localhost:${httpsPort}/` });
      }
    });
    child.on('exit', (status) => reject(new Error(`server exited ${status}:\n${out}`)));
  });
}

/** A server, a browser, a started class and a way to add students. */
async function classroom(t, { content, init, start = 'course1/a1/a1-01', level, args = [] } = {}) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'se-data-'));
  const server = await startServer(dataDir, content);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...args] });
  t.after(async () => {
    await browser.close();
    // The server saves results while closing: wait for it before deleting its folder.
    const gone = new Promise((resolve) => server.child.once('exit', resolve));
    server.child.kill();
    await gone;
    rmSync(dataDir, { recursive: true, force: true });
  });
  const errors = [];
  const open = async (url, viewport) => {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport, permissions: ['microphone'] });
    const page = await context.newPage();
    await context.addInitScript(() => { window.__SE_TEST__ = true; });
    if (init) await context.addInitScript(init);
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('dialog', (d) => d.accept());
    await page.goto(url);
    return page;
  };

  const host = await open(server.hostUrl, { width: 1400, height: 900 });
  if (level) for (const name of level) await host.getByRole('button', { name, exact: true }).click();
  await host.locator(`.unitcard[data-ref="${start}"]`).click();
  await host.getByRole('button', { name: 'Start class' }).click();
  const code = (await host.locator('#room-code').textContent()).trim();
  assert.match(code, /^\d{4}$/);
  assert.ok(!host.url().includes('key='), 'the key is removed from the address bar');
  await host.locator('.join-qr').evaluate((img) => img.decode());

  const join = async (name) => {
    const page = await open(`${server.studentUrl}?code=${code}`, { width: 390, height: 780 });
    await page.getByLabel('Your name').fill(name);
    await page.getByRole('button', { name: 'Join the class' }).click();
    await page.getByText('Waiting for your teacher…').waitFor();
    return page;
  };
  return { dataDir, host, join, errors, code, studentUrl: server.studentUrl };
}

test('a class from start to results', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const { dataDir, host, join, errors } = await classroom(t);
  const ana = await join('Ana');
  const ben = await join('Ben');

  // Raise hand -> give floor.
  await ana.getByRole('button', { name: 'Raise hand' }).click();
  await host.locator('#queue').getByText('Ana').waitFor();
  await host.locator('#queue').getByRole('button', { name: 'Give floor' }).click();
  await ana.getByText('You have the floor').waitFor();
  assert.equal(await ben.getByText('You have the floor').isVisible(), false);
  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'Take floor' }).click();
  await ana.getByText('You have the floor').waitFor({ state: 'hidden' });

  // Push an exercise; one right answer, one wrong.
  await host.locator('.lesson-card[data-section="ex-1"]').getByRole('button', { name: 'Start exercise' }).click();
  await ana.locator('.passage', { hasText: 'The López family are at home.' }).waitFor();
  await host.locator('.lesson-card[data-section="ex-1"] summary').click();
  await host.locator('.lesson-card[data-section="ex-1"] .passage strong').waitFor();
  await ana.getByLabel('Item 1', { exact: true }).fill('am');
  await ana.getByLabel('Item 2', { exact: true }).fill('is');
  await ben.getByLabel('Item 1', { exact: true }).fill('is');
  await ana.getByRole('button', { name: 'Check my answers' }).click();
  await ben.getByRole('button', { name: 'Check my answers' }).click();
  await ana.locator('.mark.correct').first().waitFor();
  await ben.locator('.mark.wrong').first().waitFor();

  const cells = async (name, expected) => {
    for (const [i, status] of expected.entries()) {
      await host.locator(`#results tr[data-student="${name}"] .cell.${status}:not(.draft)`).nth(expected.slice(0, i).filter((s) => s === status).length).waitFor();
    }
  };
  await cells('Ana', ['correct', 'correct']);
  await cells('Ben', ['wrong', 'wrong']);

  // Override a cell: the student sees the new mark.
  await host.locator('#results tr[data-student="Ben"] .cell').first().click();
  await host.locator('dialog').getByRole('button', { name: /correct/ }).click();
  await ben.locator('.mark.correct').waitFor();

  // A refresh keeps the student's work.
  await ana.reload();
  await ana.getByRole('button', { name: /Submitted/ }).waitFor();
  assert.equal(await ana.getByLabel('Item 1', { exact: true }).inputValue(), 'am');

  await host.getByRole('button', { name: 'Reveal answers' }).click();
  await host.getByRole('button', { name: 'Answers revealed' }).waitFor();

  // Self-study from the Library, without leaking host material.
  await ben.getByRole('tab', { name: 'Library' }).click();
  await ben.getByRole('button', { name: /Fixture unit/ }).click();
  await ben.getByText('Real life · Role-play').first().waitFor({ state: 'attached' });
  await ben.locator('details[data-section="reading-1"] > summary').click();
  await ben.getByRole('button', { name: 'True', exact: true }).click();
  await ben.locator('details[data-section="reading-1"]').getByRole('button', { name: 'Check my answers' }).click();
  await ben.locator('details[data-section="reading-1"] .mark.correct').waitFor();
  await ben.locator('details[data-section="roleplay-1"] > summary').click();
  assert.equal(await ben.getByText('SECRET').count(), 0);
  await host.getByRole('tab', { name: 'Teacher notes' }).click();
  await host.getByText('SECRET-TEACHER-PREP').waitFor();

  // Exam: writing goes to the teacher, who gives the points.
  await host.getByLabel('Unit of this class').selectOption('exams/a1-progress');
  await host.getByRole('button', { name: 'Start exam for students' }).click();
  await ana.getByRole('button', { name: 'am', exact: true }).click();
  await ana.getByRole('button', { name: 'Submit this part' }).click();
  await ana.getByRole('button', { name: /Submitted/ }).waitFor();
  assert.equal(await ana.locator('.mark').count(), 0, 'no marks in an exam before the reveal');
  await host.getByRole('tab', { name: 'Live results' }).click();
  await host.getByRole('button', { name: 'Ana, Writing points' }).click();
  await host.locator('dialog').getByLabel('Points').fill('12');
  await host.locator('dialog').getByRole('button', { name: 'Save' }).click();
  await host.locator('#results tr[data-student="Ana"]').getByText('22 / 45').waitFor();

  await host.getByRole('button', { name: 'End class' }).click();
  await ana.getByText('The class has ended').waitFor();
  const saved = readdirSync(path.join(dataDir, 'results'));
  assert.ok(saved.some((f) => f.endsWith('a1-01.json')));
  assert.match(readFileSync(path.join(dataDir, 'results', saved.find((f) => f.endsWith('a1-01.json'))), 'utf8'), /"Ana"/);
  assert.deepEqual(errors, []);
});

test('voice reaches only the people who should hear it', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const { host, join, errors } = await classroom(t);
  const ana = await join('Ana');
  const ben = await join('Ben');
  const cat = await join('Cat');

  // Short ids follow the join order: teacher 1, Ana 2, Ben 3, Cat 4.
  const HOST = 1;
  const ANA = 2;
  const heard = (page, source) => page.evaluate((id) => window.__seAudio.received[id] || 0, source);
  /** Frames from `source` arrive during the next moment. */
  const hears = async (page, source) => {
    const start = await heard(page, source);
    await page.waitForFunction(([id, n]) => (window.__seAudio.received[id] || 0) > n + 10, [source, start]);
  };
  const silent = async (page, source) => {
    await page.waitForTimeout(400); // frames already on their way
    const start = await heard(page, source);
    await page.waitForTimeout(700);
    assert.equal(await heard(page, source), start, `unexpected audio from ${source}`);
  };

  // (a) Teacher -> students.
  await silent(ana, HOST);
  await host.locator('button.talk').click();
  for (const page of [ana, ben, cat]) await hears(page, HOST);
  await ana.waitForFunction(() => window.__seAudio.played > 0); // the jitter buffer really plays them
  await ana.locator('.speakers [data-speaker="1"].speaking').waitFor();
  await host.locator('button.talk').click();
  await silent(ana, HOST);

  // Push-to-talk.
  await host.locator('h2').first().click();
  await host.keyboard.down('Space');
  await hears(ana, HOST);
  await host.keyboard.up('Space');
  await silent(ana, HOST);

  // (b) Student -> teacher only while holding the floor.
  await silent(host, ANA);
  const anaRow = host.locator('#participants li[data-name="Ana"]');
  await anaRow.getByRole('button', { name: 'Give floor' }).click();
  await ana.getByText('You have the floor — your microphone is on').waitFor();
  await hears(host, ANA);
  await hears(ben, ANA);
  await anaRow.locator('.tag', { hasText: 'mic' }).waitFor();
  await ana.getByRole('button', { name: 'Mute', exact: false }).click();
  await silent(host, ANA);
  await ana.getByRole('button', { name: 'Unmute' }).click();
  await hears(host, ANA);
  await anaRow.getByRole('button', { name: 'Take floor' }).click();
  await silent(host, ANA);

  // Even a modified client without the floor is dropped by the server.
  await ana.evaluate(() => new Promise((resolve) => {
    const ws = new WebSocket(`wss://${location.host}/ws`);
    ws.onopen = () => { ws.send(new Uint8Array(324).fill(1)); setTimeout(() => { ws.close(); resolve(); }, 100); };
  }));
  await silent(host, ANA);

  // (c) Breakout rooms: Ana and Ben together, Cat alone.
  await host.getByRole('tab', { name: 'Breakout rooms' }).click();
  await host.getByRole('button', { name: '+ Add room' }).click();
  await host.getByRole('button', { name: '+ Add room' }).click();
  await host.getByLabel('Move Ana').selectOption({ label: 'Room 1' });
  await host.getByLabel('Move Ben').selectOption({ label: 'Room 1' });
  // Drag and drop works too.
  await host.locator('.chip[data-name="Cat"] .name').dragTo(host.locator('.roomcard[data-room="r2"]'));
  await host.getByLabel('Activity for Room 1').selectOption({ label: 'Role-play: Meet' });
  await host.getByRole('button', { name: 'Open rooms' }).click();
  await ana.getByText(/You're in Room 1 with Ben · 0[45]:\d\d left/).waitFor();
  await cat.getByText(/You're in Room 2 · /).waitFor();
  await ana.getByRole('heading', { name: 'Meet' }).waitFor();
  assert.equal(await ana.getByText('SECRET').count(), 0);

  await hears(ben, ANA);
  await silent(cat, ANA);
  await silent(host, ANA);

  const room1 = host.locator('.roomcard[data-room="r1"]');
  await room1.getByRole('button', { name: 'Join' }).click();
  await ana.getByText(/with Ben and your teacher|with your teacher and Ben/).waitFor();
  await hears(host, ANA);
  await silent(cat, ANA);
  await host.locator('button.talk').click();
  await hears(ana, HOST);
  await silent(cat, HOST);
  await host.locator('button.talk').click();

  // Hold to talk to everyone, and a text to every room.
  await host.getByRole('button', { name: /Hold to talk/ }).hover();
  await host.mouse.down();
  await hears(cat, HOST);
  await host.mouse.up();
  await silent(cat, HOST);
  await host.getByLabel('Message to every room').fill('Two minutes left');
  await host.getByRole('button', { name: 'Send message' }).click();
  await cat.getByText('Teacher: Two minutes left').waitFor();

  // A refresh inside a room comes back to the same room.
  await ben.reload();
  await ben.getByText(/You're in Room 1 with/).waitFor();

  await host.getByRole('button', { name: 'Close rooms' }).click();
  await ana.getByText(/You're in Room/).waitFor({ state: 'hidden' });
  await silent(ben, ANA);

  // 1-to-1 shortcut.
  await host.locator('.chip[data-name="Cat"]').getByRole('button', { name: '1-to-1' }).click();
  await cat.getByText(/You're in Room \d with your teacher/).waitFor();
  await hears(host, 4);
  await silent(ana, 4);

  assert.deepEqual(errors, []);
});


/** Stand-in for the browser's speech recogniser: tests decide what was "heard". */
function fakeRecognition() {
  window.SpeechRecognition = class {
    start() {
      window.__rec = this;
      if (!this.continuous) {
        setTimeout(() => {
          const result = Object.assign(window.__heard.map((transcript) => ({ transcript })), { isFinal: true });
          this.onresult?.({ resultIndex: 0, results: [result] });
          this.onend?.();
        }, 50);
      }
    }

    stop() { setTimeout(() => this.onend?.(), 10); }

    abort() { this.stop(); }
  };
  window.__say = (text, isFinal) => {
    const result = Object.assign([{ transcript: text }], { isFinal });
    window.__rec.onresult({ resultIndex: 0, results: [result] });
  };
}

test('captions, chat, pronunciation, shared audio and video, CSV', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const content = mkdtempSync(path.join(os.tmpdir(), 'se-m3-'));
  cpSync(path.join(root, 'test', 'fixtures', 'content'), content, { recursive: true });
  mkdirSync(path.join(content, 'audio', 'a1-01'), { recursive: true });
  writeFileSync(path.join(content, 'audio', 'a1-01', 'dialogue-1.mp3'), silentMp3(6));
  writeFileSync(path.join(content, 'audio', 'a1-01', 'dialogue-1.cues.json'), JSON.stringify([{ line: 0, start: 0, end: 2 }, { line: 1, start: 2, end: 6 }]));
  const { host, join, errors } = await classroom(t, { content, init: fakeRecognition });
  t.after(() => rmSync(content, { recursive: true, force: true }));
  await host.context().route(/youtube/, (r) => r.fulfill({ body: '<p>video</p>', contentType: 'text/html' }));
  const ana = await join('Ana');
  await ana.context().route(/youtube/, (r) => r.fulfill({ body: '<p>video</p>', contentType: 'text/html' }));

  // Captions: the teacher's words reach the student; the transcript keeps final lines.
  await host.getByText('⚙ Class settings').click();
  await host.getByRole('button', { name: /Live captions: OFF/ }).click();
  await host.getByRole('button', { name: /Live captions: ON/ }).waitFor();
  await host.locator('button.talk').click();
  await host.waitForFunction(() => window.__rec?.continuous);
  await host.evaluate(() => window.__say('good morn', false));
  await ana.locator('.captions .interim').getByText('good morn').waitFor();
  await host.evaluate(() => window.__say('Good morning everyone', true));
  await ana.locator('.captions p:not(.interim)').getByText('Good morning everyone').waitFor();
  await host.locator('button.talk').click();
  await host.getByRole('tab', { name: 'Captions' }).click();
  await host.locator('.transcript').getByText('Good morning everyone').waitFor();
  const [transcript] = await Promise.all([host.waitForEvent('download'), host.getByRole('button', { name: /Download transcript/ }).click()]);
  assert.match(readFileSync(await transcript.path(), 'utf8'), /Teacher: Good morning everyone/);

  // Chat: class message, private message, delete, switched off.
  await ana.getByRole('tab', { name: 'Chat' }).click();
  await ana.getByLabel('Message').fill('<img src=x onerror=alert(1)> Hello class');
  await ana.getByRole('button', { name: 'Send' }).click();
  await ana.getByLabel('Send to').selectOption({ label: 'Teacher only' });
  await ana.getByLabel('Message').fill('I have a question');
  await ana.getByRole('button', { name: 'Send' }).click();
  await host.getByRole('tab', { name: /Chat/ }).click();
  await host.locator('.messages').getByText('I have a question').waitFor();
  await host.getByRole('button', { name: 'Delete message from Ana' }).first().click();
  await ana.locator('.messages').getByText('Hello class').waitFor({ state: 'detached' });
  assert.equal(await host.locator('.messages img').count(), 0, 'chat text is never interpreted as HTML');
  await host.getByRole('button', { name: 'Students can chat: ON' }).click();
  await ana.getByText('Your teacher has turned the chat off.').waitFor();

  // Audio for everyone, with the current line highlighted on the student's screen.
  await host.locator('.lesson-card[data-section="dialogue-1"]').getByRole('button', { name: 'Push to students' }).click();
  await ana.getByRole('tab', { name: 'Now' }).click();
  await ana.locator('.chat .bubble[data-start="2"]').waitFor();
  await host.locator('.lesson-card[data-section="dialogue-1"]').getByRole('button', { name: 'Play audio for everyone' }).click();
  await ana.getByText('Your teacher is playing: Hello').waitFor();
  await ana.locator('.chat .bubble.now[data-start="0"]').waitFor();
  await host.locator('.sharedaudio').getByRole('button', { name: 'Pause' }).click();
  await host.locator('.sharedaudio').getByRole('button', { name: 'Play' }).waitFor();
  await host.locator('.sharedaudio').getByRole('button', { name: 'Stop' }).click();
  await ana.locator('.sharedaudio').waitFor({ state: 'hidden' });
  // Self-study: tapping a line plays from it.
  await ana.locator('.chat .bubble[data-start="2"]').click();
  await ana.locator('.chat .bubble.now[data-start="2"]').waitFor();

  // Pronunciation from the dialogue: score on the phone, result in the teacher's grid.
  await host.locator('.lesson-card[data-section="dialogue-1"]').getByRole('button', { name: 'Pronunciation practice' }).click();
  await ana.evaluate(() => { window.__heard = ['hi']; });
  await ana.locator('li[data-item="p1"]').getByRole('button', { name: /Speak/ }).click();
  await ana.locator('li[data-item="p1"]').getByText('100 / 100').waitFor();
  await host.getByRole('tab', { name: 'Live results' }).click();
  await host.locator('#results tr[data-student="Ana"] .cell.correct').getByText('100').waitFor();
  const [csv] = await Promise.all([host.waitForEvent('download'), host.getByRole('button', { name: /Download CSV/ }).click()]);
  assert.match(readFileSync(await csv.path(), 'utf8'), /Ana,Pronunciation · Hello,Hi!,hi,last 100,100/);

  // Own sentences also work as a breakout-room card.
  await host.getByRole('tab', { name: 'Breakout rooms' }).click();
  await host.locator('.chip[data-name="Ana"]').getByRole('button', { name: '1-to-1' }).click();
  await host.getByLabel('Activity for Room 1').selectOption({ label: 'Pronunciation: Hello' });
  await ana.getByText(/You're in Room 1/).waitFor();
  await ana.evaluate(() => { window.__heard = ['yellow']; });
  await ana.locator('li[data-item="p2"]').getByRole('button', { name: /Speak/ }).click();
  await ana.locator('li[data-item="p2"] .word-wrong').waitFor();
  await host.getByRole('button', { name: 'Close rooms' }).click();

  // A shared YouTube video.
  await host.getByLabel('Paste a video or web link').fill('https://youtu.be/dQw4w9WgXcQ');
  await host.locator('#extratools').getByRole('button', { name: 'Share', exact: true }).click();
  await ana.locator('.sharedvideo iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]').waitFor();
  await host.getByLabel('Play from (mm:ss)').fill('1:05');
  await host.getByRole('button', { name: 'Play from', exact: true }).click();
  await ana.locator('.sharedvideo iframe[src*="start=65"]').waitFor();
  await host.getByRole('button', { name: 'Stop sharing' }).click();
  await ana.locator('.sharedvideo').waitFor({ state: 'hidden' });

  assert.deepEqual(errors, []);
});

/** Silent MPEG-1 layer III frames (32 kHz, 32 kbit/s, mono): 36 ms each. */
function silentMp3(seconds) {
  const frame = Buffer.alloc(144);
  frame.set([0xff, 0xfb, 0x18, 0xc4]);
  return Buffer.concat(Array(Math.ceil(seconds / 0.036)).fill(frame));
}

test('a whole test: timer, parts, listening played by the teacher, marking and totals out of 100', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const content = mkdtempSync(path.join(os.tmpdir(), 'se-exam-'));
  cpSync(path.join(root, 'test', 'fixtures', 'content'), content, { recursive: true });
  mkdirSync(path.join(content, 'audio', 'b1-progress'), { recursive: true });
  writeFileSync(path.join(content, 'audio', 'b1-progress', 'part-4.mp3'), silentMp3(8));
  const { host, join, errors, studentUrl } = await classroom(t, { content, start: 'exams/b1-progress', level: ['Course 1 · A1–B2', 'B1'] });
  t.after(() => rmSync(content, { recursive: true, force: true }));
  const ana = await join('Ana');
  const url = `${studentUrl}audio/b1-progress/part-4.mp3`;
  const status = () => ana.evaluate((u) => fetch(u).then((r) => r.status), url);
  assert.equal(await status(), 403, 'the listening file is not there to be fetched beforehand');

  assert.equal(await host.getByLabel('Timer in minutes').inputValue(), '90');
  await host.getByRole('button', { name: 'Start exam for students' }).click();
  await ana.getByRole('timer').getByText(/Time left: (89|90):/).waitFor();
  assert.equal(await ana.getByText('SECRET').count(), 0);

  const part = (name) => ana.getByRole('navigation', { name: 'Exam parts' }).getByRole('button', { name }).click();
  const submit = async (i = 0) => {
    await ana.getByRole('button', { name: 'Submit this part' }).nth(i).click();
    await ana.getByRole('button', { name: /Submitted/ }).waitFor();
  };
  await ana.getByRole('button', { name: 'charge' }).click();
  await submit();
  await part('Grammar');
  await ana.getByLabel('Item 1', { exact: true }).fill('looks');
  await submit();
  await part('Reading');
  await ana.getByRole('button', { name: 'False' }).click();
  await submit();

  await part('Listening');
  assert.equal(await ana.locator('audio, .player').count(), 0, 'students get no player');
  await host.getByRole('button', { name: 'Play audio for everyone' }).click();
  await ana.getByText('Your teacher is playing').waitFor();
  assert.equal(await status(), 200, 'while the teacher plays it');
  await host.locator('.sharedaudio').getByRole('button', { name: 'Stop' }).click();
  await ana.getByRole('button', { name: 'downstairs' }).click();
  await submit();

  await part('Writing');
  await ana.getByLabel('Your answer for item 1').fill('<img src=x onerror=alert(1)> Welcome to the team!');
  await submit();
  await part(/Speaking/);

  await host.getByRole('tab', { name: 'Live results' }).click();
  for (const [name, points] of [['Writing', '12'], ['Speaking (with your teacher)', '13.5']]) {
    await host.getByRole('button', { name: `Ana, ${name} points` }).click();
    await host.locator('dialog').getByLabel('Points').fill(points);
    await host.locator('dialog').getByRole('button', { name: 'Save' }).click();
  }
  // 15 + 25 + 15 + 15 + 12 + 13.5
  await host.locator('#results tr[data-student="Ana"]').getByText('95.5 / 100').waitFor();
  await host.getByRole('button', { name: 'Reveal answers' }).click();
  await part('Grammar');
  await ana.locator('.mark.correct').waitFor();
  const [csv] = await Promise.all([host.waitForEvent('download'), host.getByRole('button', { name: /Download CSV/ }).click()]);
  const text = readFileSync(await csv.path(), 'utf8');
  assert.match(text, /Ana,B1 Progress Test,Exam total,,,95\.5\/100/);
  assert.match(text, /onerror=alert/);
  assert.deepEqual(errors.filter((e) => !e.includes('403')), []);
});

/**
 * Sound stays suspended until the user really touches the page, as on a phone. The Chrome flag alone
 * is not enough here: Playwright's own scripts count as a gesture and fake capture allows autoplay.
 */
function phoneAudio() {
  let touched = false;
  window.addEventListener('pointerdown', (e) => { touched ||= e.isTrusted; }, true);
  window.AudioContext = class extends window.AudioContext {
    constructor(options) {
      super(options);
      if (!touched) this.suspend();
    }

    resume() { return touched ? super.resume() : new Promise(() => {}); }
  };
}

test('a phone that needs a tap for the microphone, and the microphone test', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const { host, join, errors } = await classroom(t, { args: ['--autoplay-policy=user-gesture-required'], init: phoneAudio });
  const ana = await join('Ana');
  const sent = () => ana.evaluate(() => window.__seAudio.sent);

  // Test microphone: a level and a verdict, nothing sent to anyone.
  await ana.getByRole('button', { name: 'Test microphone' }).click();
  await ana.locator('.mictest').getByText('We can hear you ✓').waitFor();
  await ana.waitForFunction(() => parseFloat(document.querySelector('.mictest i').style.width) > 0);
  await ana.getByRole('button', { name: 'Test microphone', disabled: false }).waitFor({ timeout: 12_000 });
  assert.equal(await sent(), 0);

  // After a reload the student has not touched the page when the floor is given.
  await ana.reload();
  await ana.getByText('Waiting for your teacher…').waitFor();
  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'Give floor' }).click();
  const tap = ana.getByRole('button', { name: 'Tap to turn on your microphone' });
  await tap.waitFor();
  await ana.locator('.mic', { hasText: 'Tap to turn on' }).waitFor();
  assert.equal(await sent(), 0);
  await tap.click();
  await ana.waitForFunction(() => window.__seAudio.sent > 10);
  await ana.getByText('You have the floor — your microphone is on').waitFor();
  await ana.locator('.mic', { hasText: 'Microphone on' }).waitFor();
  await tap.waitFor({ state: 'hidden' });

  // Brave: told which browser to use, with the class link ready to paste there.
  const brave = await ana.context().browser().newContext({ ignoreHTTPSErrors: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await brave.addInitScript(() => { Object.defineProperty(navigator, 'brave', { value: {} }); });
  const page = await brave.newPage();
  await page.goto(ana.url().split('?')[0] + '?code=1234');
  await page.getByText('Brave blocks speech recognition').waitFor();
  await page.getByRole('button', { name: 'Copy link' }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^https:.*\?code=1234$/);
  assert.deepEqual(errors, []);
});

test('whiteboard: drawing, a student at the board, pictures and an exercise', { timeout: 120_000, skip: !chromium && 'playwright is not installed' }, async (t) => {
  const { host, join, errors, dataDir } = await classroom(t);
  const ana = await join('Ana');
  const ben = await join('Ben');
  // How many pixels of a page's canvas are not white.
  const ink = (page) => page.locator('.boardcanvas').evaluate((c) => {
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 700) n += 1;
    return n;
  });
  const inkAbove = (page, n) => page.waitForFunction((min) => {
    const c = document.querySelector('.boardcanvas');
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    let found = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 700) found += 1;
    return found > min;
  }, n);
  const draw = async (page, y) => {
    const canvas = page.locator('.boardcanvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * y, { steps: 12 });
    await page.mouse.up();
  };

  await host.getByRole('button', { name: 'Whiteboard' }).click();
  await draw(host, 0.2);
  assert.equal(await ben.locator('.boardcanvas').count(), 0, 'not shown yet');
  await host.getByRole('button', { name: 'Show to students' }).click();
  await inkAbove(ben, 100);
  const first = await ink(ben);
  await draw(ben, 0.4); // view only
  await ben.waitForTimeout(300);
  assert.equal(await ink(ben), first);

  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'To the board' }).click();
  await ana.getByText('You are at the board').first().waitFor();
  await ben.getByText('Ana is at the board').waitFor();
  await draw(ana, 0.6);
  await inkAbove(host, first + 100);
  await inkAbove(ben, first + 100);

  // A picture from the teacher's computer.
  const png = await host.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 300; c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = '#1d4ed8'; x.fillRect(0, 0, 300, 200);
    return c.toDataURL('image/png').split(',')[1];
  });
  const before = await ink(ben);
  await host.locator('.images input[accept]').setInputFiles({ name: 'blue.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await host.getByRole('button', { name: 'Add blue.png' }).click();
  await inkAbove(ben, before + 20_000);
  assert.equal(await host.locator('.thumb').count(), 1);
  // Pictures are for members of the class only.
  const address = await ben.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/board-img/')));
  const stranger = await ben.context().browser().newContext({ ignoreHTTPSErrors: true });
  assert.equal((await stranger.request.get(address)).status(), 403);
  assert.equal((await stranger.request.post(new URL('/api/board/image', address).href, { data: 'x', headers: { 'Content-Type': 'image/png' } })).status(), 403);
  await stranger.close();

  const [file] = await Promise.all([host.waitForEvent('download'), host.getByRole('button', { name: /Download board/ }).click()]);
  assert.equal(file.suggestedFilename(), 'board-page-1.png');

  // The top bar stays on one row on a laptop screen.
  await host.setViewportSize({ width: 1280, height: 800 });
  assert.ok(await host.locator('.bar').evaluate((bar) => bar.scrollWidth <= bar.clientWidth), 'nothing is cut off');

  // An exercise on the board, answered by Ana and checked.
  await host.getByRole('button', { name: 'Whiteboard' }).click(); // back to the lesson
  await host.locator('.lesson-card[data-section="ex-1"]').getByRole('button', { name: 'Put on the board' }).click();
  await ana.getByLabel('Board item 1', { exact: true }).fill('am');
  await ana.getByLabel('Board item 2', { exact: true }).fill('am');
  await host.waitForFunction(() => document.querySelector('[aria-label="Board item 1"]')?.value === 'am'
    && document.querySelector('[aria-label="Board item 2"]')?.value === 'am');
  await host.getByRole('button', { name: '✓ Check' }).click();
  await host.getByRole('button', { name: 'Whiteboard' }).click();
  await host.getByRole('tab', { name: 'Live results' }).click();
  await host.locator('#results tr[data-student="Ana"] .cell.correct').first().waitFor();
  await host.locator('#results tr[data-student="Ana"] .cell.wrong').first().waitFor();

  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'Back from board' }).click();
  await ana.getByText('You are at the board').first().waitFor({ state: 'hidden' });
  assert.equal(await ana.getByLabel('Board item 1', { exact: true }).count(), 0);
  assert.ok(readdirSync(path.join(dataDir, 'board', 'images')).length === 1);
  assert.deepEqual(errors, []);
});
