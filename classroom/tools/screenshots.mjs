// Re-creates the README screenshots in docs/screenshots/ from the real course content.
// Needs Playwright (npm i -g playwright, or any copy Node can resolve) and the recorded audio of a1-01.
//   node tools/screenshots.mjs
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/index.js';
import { loadConfig } from '../server/config.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = path.join(import.meta.dirname, '..', '..', 'docs', 'screenshots');
mkdirSync(out, { recursive: true });
const data = mkdtempSync(path.join(os.tmpdir(), 'se-shots-'));

// A made-up address, so no real one ends up in the pictures.
const server = await startServer({
  ...loadConfig({ DATA_DIR: data, PORT: '0', HTTPS_PORT: '0' }),
  interfaces: [{ ip: '192.168.1.20', name: 'Wi-Fi' }],
});
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/** Stand-in for the browser's speech recogniser. */
function fakeRecognition() {
  window.SpeechRecognition = class {
    start() {
      window.__rec = this;
      if (this.continuous) return;
      setTimeout(() => {
        const result = Object.assign([{ transcript: window.__heard }], { isFinal: true });
        this.onresult?.({ resultIndex: 0, results: [result] });
        this.onend?.();
      }, 50);
    }

    stop() { setTimeout(() => this.onend?.(), 10); }

    abort() { this.stop(); }
  };
  window.__say = (text) => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
}

const open = async (url, options) => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, permissions: ['microphone'], ...options });
  await context.addInitScript(fakeRecognition);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto(url);
  return page;
};

const shot = async (page, name) => {
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((el) => el.remove()));
  const file = path.join(out, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 78 });
  console.log(`${name}.jpg  ${Math.round(statSync(file).size / 1024)} KB`);
};

try {
  const host = await open(server.hostUrl, { viewport: { width: 1280, height: 800 } });

  // 1. Picker
  await host.getByRole('button', { name: /Advanced/ }).first().click();
  await host.getByRole('button', { name: 'C1', exact: true }).click();
  await shot(host, '1-picker');

  await host.getByRole('button', { name: /Course 1/ }).first().click();
  await host.getByRole('button', { name: 'A1', exact: true }).click();
  await host.locator('.unitcard[data-ref="course1/a1/a1-01"]').click();
  await host.getByRole('button', { name: 'Start class' }).click();
  const code = (await host.locator('#room-code').textContent()).trim();

  const join = async (name) => {
    const page = await open(`https://localhost:${server.ports.https}/?code=${code}`,
      { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.getByLabel('Your name').fill(name);
    await page.getByRole('button', { name: 'Join the class' }).click();
    await page.getByText('Waiting for your teacher…').waitFor();
    return page;
  };
  const ana = await join('Ana');
  const ben = await join('Ben');
  const cat = await join('Sofía');

  // 2. Teacher's class view
  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'Give floor' }).click();
  await ana.getByText('You have the floor').waitFor();
  await ben.getByRole('button', { name: 'Raise hand' }).click();
  await host.locator('#queue').getByText('Ben').waitFor();
  await host.getByRole('tab', { name: 'Teacher notes' }).click();
  await shot(host, '2-teacher');
  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'Take floor' }).click();

  // 3. Graded exercise
  await host.locator('.lesson-card[data-section="ex-5"]').getByRole('button', { name: 'Start exercise' }).click();
  const typed = ['three', 'seben', 'eleven', 'two', 'thirteen', 'fifteen', 'eighteen', 'twenty'];
  for (const [i, value] of typed.entries()) await cat.getByLabel(`Item ${i + 1}`, { exact: true }).fill(value);
  await cat.getByRole('button', { name: 'Check my answers' }).click();
  await cat.locator('.mark.wrong').first().waitFor();
  await cat.locator('.mark.close').first().waitFor();
  await cat.getByLabel('Item 1', { exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await cat.evaluate(() => window.scrollBy(0, 180));
  await shot(cat, '3-exercise');

  // 4. Shared audio with live captions
  await host.getByText('⚙ Class settings').click();
  await host.getByRole('button', { name: /Live captions: OFF/ }).click();
  await host.getByRole('button', { name: /Live captions: ON/ }).waitFor();
  await host.getByText('⚙ Class settings').click();
  const dialogue = host.locator('.lesson-card[data-section="dialogue-1"]');
  await dialogue.getByRole('button', { name: 'Push to students' }).click();
  await ben.locator('.chat .bubble').first().waitFor();
  await dialogue.getByRole('button', { name: 'Play audio for everyone' }).click();
  await ben.locator('.chat .bubble.now').first().waitFor();
  await host.locator('button.talk').click();
  await host.waitForFunction(() => window.__rec?.continuous);
  await host.evaluate(() => window.__say('Listen. How does the receptionist ask for her name?'));
  await ben.locator('.captions').getByText('How does the receptionist').waitFor();
  await shot(ben, '4-captions-audio');
  await host.locator('button.talk').click();
  await host.locator('.sharedaudio').getByRole('button', { name: 'Stop' }).click();
  await host.getByText('⚙ Class settings').click();
  await host.getByRole('button', { name: /Live captions: ON/ }).click();
  await host.getByRole('button', { name: /Live captions: OFF/ }).waitFor();
  await host.getByText('⚙ Class settings').click();

  // 6. Pronunciation (before the rooms, while everyone is in the main room)
  await dialogue.getByRole('button', { name: 'Pronunciation practice' }).click();
  await ana.evaluate(() => { window.__heard = 'hi I have a reservation my name is Valeria'; });
  const item = ana.locator('li[data-item="p2"]');
  await item.getByRole('button', { name: /Speak/ }).click();
  await item.getByText(/\/ 100/).waitFor();
  await item.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(ana, '6-pronunciation');

  // 5. Two breakout rooms
  await host.getByRole('tab', { name: 'Breakout rooms' }).click();
  await host.getByRole('button', { name: '+ Add room' }).click();
  await host.getByRole('button', { name: '+ Add room' }).click();
  await host.getByLabel('Move Ana').selectOption({ label: 'Room 1' });
  await host.getByLabel('Move Ben').selectOption({ label: 'Room 1' });
  await host.getByLabel('Move Sofía').selectOption({ label: 'Room 2' });
  await host.getByLabel('Activity for Room 1').selectOption({ label: 'Role-play: Check-in at a hotel' });
  await host.getByRole('button', { name: 'Open rooms' }).click();
  await ana.getByText(/You're in Room 1/).waitFor();
  await shot(host, '5-rooms');

  // 7. Whiteboard: an exercise, a student at the board, some notes
  await host.getByRole('button', { name: 'Close rooms' }).click();
  await host.locator('.lesson-card[data-section="ex-5"]').getByRole('button', { name: 'Put on the board' }).click();
  await host.locator('#participants li[data-name="Ana"]').getByRole('button', { name: 'To the board' }).click();
  await ana.getByLabel('Board item 1', { exact: true }).fill('three');
  await ana.getByLabel('Board item 2', { exact: true }).fill('seben');
  await ana.getByLabel('Board item 3', { exact: true }).fill('eleven');
  await ana.getByLabel('Board item 4', { exact: true }).fill('two');
  await host.waitForFunction(() => document.querySelector('[aria-label="Board item 4"]')?.value === 'two');
  await host.getByRole('button', { name: '✓ Check' }).click();
  const canvas = host.locator('.boardcanvas');
  await host.getByRole('button', { name: 'Colour #dc2626' }).click();
  await host.getByRole('button', { name: 'Circle' }).click();
  // Measured after the toolbar clicks, which can scroll the column.
  const box = await canvas.boundingBox();
  await host.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.3);
  await host.mouse.down();
  await host.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.5, { steps: 8 });
  await host.mouse.up();
  await host.getByRole('button', { name: 'Text' }).click();
  await canvas.click({ position: { x: box.width * 0.6, y: box.height * 0.56 } });
  await host.getByLabel('Text for the board').fill('12 = twelve');
  await host.keyboard.press('Enter');
  const cut = await host.locator('.bar').evaluate((bar) => bar.scrollWidth - bar.clientWidth);
  if (cut > 0) throw new Error(`the top bar is cut off by ${cut}px at 1280`);
  await shot(host, '7-whiteboard');
} finally {
  await browser.close();
  await server.close();
  rmSync(data, { recursive: true, force: true });
}
