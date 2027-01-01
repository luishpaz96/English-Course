// Renders an exercise of any kind (CONTENT_SCHEMA §2), in answer mode or as a read-only key.
import { h, fill } from './dom.js';
import { md } from './markdown.js';
import { gapCount } from './grading.js';

export const MARKS = {
  correct: ['✔', 'Correct'],
  close: ['≈', 'Almost'],
  wrong: ['✘', 'Not quite'],
  pending: ['…', 'Waiting for your teacher'],
};

const GAP = /_{3,}/;
const CLOZE = /\[\[(\d+)\]\]/g;

let uid = 0;

/**
 * @param exercise
 * @param opts {
 *   values: { n: string | string[] } — updated in place as the student types
 *   locked: inputs disabled
 *   result: graded view from the server ({ final, marked, items }) or null
 *   key: true to show answers under every item (teacher view / revealed)
 *   onChange(), onSubmit()
 *   submitLabel
 * }
 */
export function renderExercise(exercise, opts = {}) {
  const { values = {}, locked = false, result = null, key = false, readOnly = false } = opts;
  const id = `ex${++uid}`;
  const disabled = locked || readOnly;
  const change = (n, value) => {
    values[n] = value;
    opts.onChange?.(n);
  };

  const gapInput = (item, index, count) => {
    const current = values[item.n];
    const value = count > 1 ? current?.[index] ?? '' : Array.isArray(current) ? current[0] : current ?? '';
    const status = result?.items[item.n]?.gaps?.[index] ?? result?.items[item.n]?.status;
    return h('input', {
      class: `gap ${status || ''}`, type: 'text', value, disabled, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-label': `Item ${item.n}${count > 1 ? `, gap ${index + 1}` : ''}`,
      oninput: (e) => {
        if (count === 1) return change(item.n, e.target.value);
        const next = Array.from({ length: count }, (_, i) => values[item.n]?.[i] ?? '');
        next[index] = e.target.value;
        change(item.n, next);
      },
    });
  };

  const buttons = (item, choices) => {
    const group = h('div', { class: 'choices', role: 'group', 'aria-label': `Answer for item ${item.n}` });
    for (const [value, label] of choices) {
      const pressed = values[item.n] === value;
      group.append(h('button', {
        type: 'button', class: 'choice', disabled, 'aria-pressed': String(pressed), dataset: { value },
        onclick: () => {
          change(item.n, value);
          for (const b of group.children) b.setAttribute('aria-pressed', String(b.dataset.value === value));
        },
      }, label));
    }
    return group;
  };

  const order = (item) => {
    const words = String(item.prompt).split(/\s+\/\s+|\s*\/\s*/).filter(Boolean);
    // Rebuild the tapped order from a saved sentence.
    const picked = [];
    let rest = String(values[item.n] ?? '');
    while (rest) {
      const i = words.findIndex((w, k) => !picked.includes(k) && (rest === w || rest.startsWith(`${w} `)));
      if (i < 0) break;
      picked.push(i);
      rest = rest.slice(words[i].length + 1);
    }
    const sentence = h('div', { class: 'sentence', 'aria-live': 'polite', 'aria-label': 'Your sentence' });
    const bank = h('div', { class: 'words' });
    const draw = () => {
      fill(sentence, picked.length ? picked.map((i, pos) => h('button', {
        type: 'button', class: 'word', disabled, title: 'Remove this word',
        onclick: () => { picked.splice(pos, 1); update(); },
      }, words[i])) : h('span', { class: 'muted' }, 'Tap the words in order'));
      fill(bank, words.map((w, i) => h('button', {
        type: 'button', class: 'word', disabled: disabled || picked.includes(i),
        onclick: () => { picked.push(i); update(); },
      }, w)));
    };
    const update = () => {
      change(item.n, picked.map((i) => words[i]).join(' '));
      draw();
    };
    draw();
    return h('div', { class: 'order' }, sentence, bank);
  };

  const feedback = (item) => {
    const marked = result?.items[item.n];
    const answers = marked?.answers ?? (key ? item.answers : undefined);
    const model = marked?.model || (key ? item.model : '');
    const parts = [];
    if (marked?.status) {
      const [symbol, label] = MARKS[marked.status];
      parts.push(h('span', { class: `mark ${marked.status}` }, `${symbol} ${label}${marked.note ? ` — ${marked.note[0].toLowerCase()}${marked.note.slice(1)}` : ''}`));
    }
    const shown = (answers || []).join('  ·  ');
    if (shown && marked?.status !== 'correct') {
      parts.push(h('span', { class: 'key' }, 'Answer: ', h('strong', {}, shown.replace(/\s*\|\s*/g, ', '))));
    }
    if (model && model !== (answers || [])[0]) parts.push(h('span', { class: 'key' }, 'Model: ', md(model, { inline: true })));
    return parts.length ? h('div', { class: 'feedback' }, parts) : null;
  };

  const itemBody = (item) => {
    const kind = exercise.kind || 'gap';
    const prompt = String(item.prompt ?? '');
    if (kind === 'order') return readOnly ? [md(prompt)] : [order(item)];
    if (kind === 'choice') {
      return [md(prompt), buttons(item, (item.options || []).map((o) => [o, o]))];
    }
    if (kind === 'truefalse') return [md(prompt), buttons(item, [['T', 'True'], ['F', 'False']])];
    if (kind === 'match') {
      const select = h('select', {
        disabled, 'aria-label': `Match for ${prompt}`, onchange: (e) => change(item.n, e.target.value),
      }, h('option', { value: '' }, 'Choose…'), (item.options || []).map((o) => h('option', { value: o }, o)));
      select.value = values[item.n] ?? '';
      return [h('div', { class: 'match' }, md(prompt), select)];
    }
    if (kind === 'transform' || kind === 'open' || exercise.grading === 'teacher' && !GAP.test(prompt)) {
      const box = h('textarea', {
        rows: kind === 'open' ? 4 : 2, disabled, id: `${id}-${item.n}`, 'aria-label': `Your answer for item ${item.n}`,
        placeholder: 'Write your answer…', oninput: (e) => change(item.n, e.target.value),
      });
      box.value = values[item.n] ?? '';
      return [md(prompt), readOnly ? null : box];
    }
    // gap
    const count = gapCount(item);
    const pieces = prompt.split(new RegExp(GAP.source, 'g'));
    if (readOnly) return [md(prompt)];
    if (pieces.length === 1) return [md(prompt), h('div', {}, Array.from({ length: count }, (_, i) => gapInput(item, i, count)))];
    const line = h('p', { class: 'gapline' });
    pieces.forEach((piece, i) => {
      if (piece) line.append(md(piece, { inline: true }));
      if (i < pieces.length - 1) line.append(gapInput(item, i, count));
    });
    return [line];
  };

  // Multiple-choice cloze: the options stay visible to the teacher too.
  const gapSelect = (item) => {
    const status = result?.items[item.n]?.status;
    const select = h('select', {
      class: `gap ${status || ''}`, disabled, 'aria-label': `Item ${item.n}`, onchange: (e) => change(item.n, e.target.value),
    }, h('option', { value: '' }, 'Choose…'), item.options.map((o) => h('option', { value: o }, o)));
    select.value = values[item.n] ?? '';
    return select;
  };

  const cloze = () => {
    const passage = md(String(exercise.text || '').replace(CLOZE, '⁅$1⁆'));
    passage.classList.add('cloze');
    const walker = document.createTreeWalker(passage, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const pieces = node.textContent.split(/⁅(\d+)⁆/);
      if (pieces.length === 1) continue;
      node.replaceWith(...pieces.map((piece, i) => {
        if (i % 2 === 0) return piece;
        const item = exercise.items.find((x) => String(x.n) === piece);
        if (!item) return `(${piece})`;
        const control = item.options?.length ? gapSelect(item) : readOnly ? '______' : gapInput(item, 0, 1);
        return h('span', { class: 'clozegap' }, h('sup', {}, piece), control);
      }));
    }
    const notes = exercise.items.map((item) => {
      const f = feedback(item);
      return f ? h('li', { value: Number(item.n) || null }, f) : null;
    }).filter(Boolean);
    return [passage, notes.length ? h('ol', { class: 'clozekey' }, notes) : null];
  };

  const number = exercise.number ? `Exercise ${exercise.number}` : null;
  // Other kinds may come with a short passage to read first.
  const passage = exercise.kind !== 'cloze' && exercise.text ? md(exercise.text) : null;
  passage?.classList.add('passage');
  const body = exercise.kind === 'cloze' && exercise.text
    ? cloze()
    : [h('ol', { class: 'items' }, (exercise.items || []).map((item) => h('li', {
      value: Number(item.n) || null, class: result?.items[item.n]?.status || '', dataset: { n: item.n },
    }, itemBody(item), feedback(item))))];

  const submitted = result?.final;
  return h('section', { class: 'exercise', dataset: { exercise: exercise.id } },
    number ? h('p', { class: 'eyebrow' }, number) : null,
    h('h3', {}, md(exercise.title || 'Exercise', { inline: true })),
    passage,
    exercise.bank?.length ? h('ul', { class: 'bank', 'aria-label': 'Word bank' }, exercise.bank.map((w) => h('li', {}, w))) : null,
    body,
    opts.onSubmit ? h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary submit', disabled: locked, onclick: opts.onSubmit },
        submitted && locked ? 'Submitted ✔' : opts.submitLabel || 'Check my answers')) : null);
}
