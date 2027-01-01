// Pronunciation practice: listen to the model, say it, see which words came through.
import { h, fill } from './dom.js';
import { scorePronunciation } from './grading.js';
import { canSay, say, recognitionSupported, PRON_NOTICE } from './speech.js';
import { playSegment } from './player.js';

const level = (score) => (score >= 80 ? 'correct' : score >= 50 ? 'close' : 'wrong');

/**
 * @param opts { activityId, title, items, results: Map, recognizer, send(t, payload) }
 */
export function renderPronunciation({ activityId, title, items, results, recognizer, send }) {
  const supported = recognitionSupported();

  const card = (item) => {
    const key = `${activityId}|${item.itemId}`;
    const sentence = h('p', { class: 'target' });
    const outcome = h('div', { class: 'feedback', 'aria-live': 'polite' });
    const draw = (message = '') => {
      const r = results.get(key);
      fill(sentence, r?.words ? r.words.map((w) => [h('span', { class: `word-${w.status}`, title: w.status }, w.word), ' ']) : item.text);
      fill(outcome,
        r ? [h('span', { class: `mark ${level(r.last)}` }, `${r.last} / 100`),
          h('span', { class: 'muted' }, `Best: ${r.best}`),
          h('span', { class: 'muted' }, `Heard: “${r.heard}”`)] : null,
        message ? h('span', { class: 'muted' }, message) : null);
    };
    const speak = h('button', {
      type: 'button', class: 'btn small primary', disabled: !supported,
      onclick: async () => {
        speak.disabled = true;
        speak.textContent = '● Listening…';
        let message = '';
        try {
          const alternatives = await recognizer.once();
          if (alternatives.length) {
            const scored = scorePronunciation(item.text, alternatives);
            const best = Math.max(scored.score, results.get(key)?.best ?? 0);
            results.set(key, { last: scored.score, best, heard: scored.heard, words: scored.words });
            send('pron', { activityId, itemId: item.itemId, alternatives: alternatives.slice(0, 5).map((a) => a.slice(0, 500)) });
          } else message = 'I didn’t hear anything. Try again.';
        } catch (err) { message = err.message; }
        speak.disabled = false;
        speak.textContent = '🎤 Speak';
        draw(message);
      },
    }, '🎤 Speak');
    draw();
    return h('li', { class: 'card', dataset: { item: item.itemId } },
      item.speaker ? h('p', { class: 'eyebrow' }, item.speaker) : null,
      sentence,
      h('div', { class: 'actions' },
        item.audio || canSay() ? h('button', {
          type: 'button', class: 'btn small',
          onclick: () => (item.audio ? playSegment(item.audio, item.start, item.end) : say(item.text)),
        }, '🔊 Listen') : null,
        speak),
      outcome);
  };

  return h('section', { class: 'pron' },
    h('h2', {}, title || 'Pronunciation practice'),
    supported ? null : h('p', { class: 'card', role: 'alert' }, PRON_NOTICE),
    h('ol', { class: 'pronlist' }, items.map(card)));
}
