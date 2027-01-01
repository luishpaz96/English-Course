// The whiteboard on screen: canvas, tools and gap answers. Used by both apps.
import { h, fill } from './dom.js';
import { applyOp, currentPage } from './board-state.js';
import { drawPage, RATIO } from './board-draw.js';
import { gapCount } from './grading.js';

const TOOLS = [
  ['pen', '✏️ Pen'], ['highlighter', '🖍 Highlight'], ['eraser', '🧽 Eraser'], ['text', '🔤 Text'],
  ['line', '╱ Line'], ['arrow', '➜ Arrow'], ['rect', '▭ Box'], ['ellipse', '◯ Circle'], ['select', '✋ Move picture'],
];
const COLORS = ['#111827', '#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea'];
const SIZES = [['Thin', 0.003], ['Medium', 0.006], ['Thick', 0.012]];
const SHAPES = ['line', 'arrow', 'rect', 'ellipse'];
const SEND_EVERY = 60; // ms between the pieces of a stroke

const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function createBoardView({ isHost, send, me, people }) {
  let board = null;
  const tool = { kind: 'pen', color: COLORS[0], size: SIZES[1][1] };
  let drag = null;
  let selected = null;
  let frame = 0;
  let formKey = '';

  const canvas = h('canvas', { width: 1600, height: 1600 / RATIO, class: 'boardcanvas', role: 'img', 'aria-label': 'Whiteboard' });
  const stage = h('div', { class: 'boardstage' }, canvas);
  const banner = h('p', { class: 'boardbanner', 'aria-live': 'polite' });
  const pageLabel = h('span', { class: 'pagelabel' });
  const form = h('div', { class: 'boardform' });

  const page = () => currentPage(board);
  const mayWrite = () => Boolean(board) && (isHost || board.writer === me());
  const op = (o) => send('board', { op: o });
  /** Draw it here at once and tell the others. */
  const local = (o) => {
    if (applyOp(board, o, isHost ? 'host' : me())) op(o);
    redraw();
  };

  const redraw = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (board) drawPage(canvas, page(), { onLoad: redraw, selected });
    });
  };

  // ---------- tools ----------

  const button = (label, onclick, props = {}) => h('button', { type: 'button', class: 'btn small', onclick, ...props }, label);
  const toolButtons = TOOLS.filter(([id]) => isHost || id !== 'select').map(([id, label]) => button(label, () => {
    tool.kind = id;
    if (id !== 'select') selected = null;
    paintTools();
    redraw();
  }, { dataset: { tool: id } }));
  const colorButtons = COLORS.map((c) => h('button', {
    type: 'button', class: 'swatch', style: `background:${c}`, 'aria-label': `Colour ${c}`, dataset: { color: c },
    onclick: () => { tool.color = c; paintTools(); },
  }));
  const sizeSelect = h('select', { 'aria-label': 'Line size', onchange: (e) => { tool.size = Number(e.target.value); } },
    SIZES.map(([name, value]) => h('option', { value }, name)));
  sizeSelect.value = String(tool.size);

  function paintTools() {
    for (const b of toolButtons) b.setAttribute('aria-pressed', String(b.dataset.tool === tool.kind));
    for (const b of colorButtons) b.setAttribute('aria-pressed', String(b.dataset.color === tool.color));
    canvas.dataset.tool = tool.kind;
  }

  const removeImage = button('🗑 Remove picture', () => {
    if (selected) op({ type: 'remove', pageId: page().id, id: selected });
    selected = null;
  }, { hidden: true });

  const toolbar = h('div', { class: 'boardtools', role: 'toolbar', 'aria-label': 'Drawing tools' },
    toolButtons, h('span', { class: 'swatches' }, colorButtons), sizeSelect,
    button('↶ Undo', () => op({ type: 'undo', pageId: page().id })),
    button('↷ Redo', () => op({ type: 'redo', pageId: page().id })),
    removeImage);

  const showButton = button('', () => op({ type: 'show', on: !board.shown }), { class: 'btn small primary showboard' });
  const takeBack = button('Take the board back', () => op({ type: 'writer', id: null }), { hidden: true });
  const pages = isHost ? h('div', { class: 'boardpages' },
    showButton, takeBack,
    button('◀', () => op({ type: 'page', index: Math.max(0, board.page - 1) }), { 'aria-label': 'Previous page' }),
    pageLabel,
    button('▶', () => op({ type: 'page', index: Math.min(board.pages.length - 1, board.page + 1) }), { 'aria-label': 'Next page' }),
    button('+ Page', () => op({ type: 'addPage' })),
    button('Clear page', () => op({ type: 'clear', pageId: page().id })),
    button('New board', () => { if (window.confirm('Delete every page of this board?')) op({ type: 'reset' }); }),
    button('⬇ Download board', download)) : h('div', { class: 'boardpages' }, pageLabel);

  function download() {
    const copy = h('canvas', { width: canvas.width, height: canvas.height });
    board.pages.forEach((p, i) => {
      drawPage(copy, p);
      const a = h('a', { href: copy.toDataURL('image/png'), download: `board-page-${i + 1}.png` });
      document.body.append(a);
      a.click();
      a.remove();
    });
  }

  // ---------- pointer ----------

  const spot = (e) => {
    const box = canvas.getBoundingClientRect();
    const at = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
      .map((v) => Math.round(Math.max(0, Math.min(1, v)) * 10_000) / 10_000);
    if (e.pointerType === 'pen' && e.pressure > 0) at.push(Math.round(e.pressure * 100) / 100);
    return at;
  };

  function typeText(at) {
    const input = h('input', { type: 'text', class: 'boardtext', maxlength: 300, 'aria-label': 'Text for the board', placeholder: 'Type, then Enter' });
    input.style.left = `${Math.min(at[0], 0.6) * 100}%`;
    input.style.top = `${Math.min(at[1], 0.9) * 100}%`;
    input.style.color = tool.color;
    const pageId = page().id;
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const text = input.value.trim();
      input.remove();
      if (keep && text) local({ type: 'add', pageId, item: { id: newId(), kind: 'text', color: tool.color, size: tool.size, x: at[0], y: at[1], text } });
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    stage.append(input);
    input.focus();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!mayWrite() || drag || e.button > 0) return;
    e.preventDefault();
    const at = spot(e);
    const pageId = page().id;
    if (tool.kind === 'text') return typeText(at);
    if (tool.kind === 'select') {
      const item = page().items.findLast((i) => i.kind === 'image' && at[0] >= i.x && at[0] <= i.x + i.w && at[1] >= i.y && at[1] <= i.y + i.h);
      selected = item?.id ?? null;
      removeImage.hidden = !selected;
      if (item) {
        const resize = at[0] > item.x + item.w - 0.04 && at[1] > item.y + item.h - 0.06;
        drag = { pointer: e.pointerId, pageId, item, resize, start: at, box: { x: item.x, y: item.y, w: item.w, h: item.h }, sent: 0 };
        canvas.setPointerCapture(e.pointerId);
      }
      return redraw();
    }
    const id = newId();
    const base = { id, kind: tool.kind, color: tool.color, size: tool.kind === 'eraser' ? tool.size * 5 : tool.kind === 'highlighter' ? tool.size * 4 : tool.size };
    const shape = SHAPES.includes(tool.kind);
    canvas.setPointerCapture(e.pointerId);
    drag = { pointer: e.pointerId, pageId, id, shape, waiting: [], sent: Date.now() };
    local({ type: 'add', pageId, item: shape ? { ...base, a: at, b: at } : { ...base, points: [at] } });
  });

  /** Send what has not been sent yet (all pieces of a stroke go in small batches). */
  function flush() {
    if (!drag) return;
    clearTimeout(drag.timer);
    drag.timer = null;
    drag.sent = Date.now();
    if (drag.item) {
      const { id, x, y, w, h: height } = drag.item;
      op({ type: 'move', pageId: drag.pageId, id, x, y, w, h: height });
    } else if (drag.shape) {
      if (drag.end) op({ type: 'shape', pageId: drag.pageId, id: drag.id, b: drag.end });
    } else if (drag.waiting.length) {
      op({ type: 'points', pageId: drag.pageId, id: drag.id, points: drag.waiting.splice(0, 200) });
    }
  }

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer || !board) return;
    const at = spot(e);
    if (drag.item) {
      const { box, start } = drag;
      const dx = at[0] - start[0];
      const dy = at[1] - start[1];
      if (drag.resize) {
        const scale = Math.max(0.1, (box.w + dx) / box.w);
        Object.assign(drag.item, { w: Math.min(1.4, box.w * scale), h: Math.min(1.4, box.h * scale) });
      } else Object.assign(drag.item, { x: box.x + dx, y: box.y + dy });
    } else if (drag.shape) {
      drag.end = at;
      applyOp(board, { type: 'shape', pageId: drag.pageId, id: drag.id, b: at }, isHost ? 'host' : me());
    } else {
      applyOp(board, { type: 'points', pageId: drag.pageId, id: drag.id, points: [at] }, isHost ? 'host' : me());
      drag.waiting.push(at);
    }
    redraw();
    if (Date.now() - drag.sent >= SEND_EVERY) flush();
    else drag.timer ??= setTimeout(flush, SEND_EVERY);
  });

  const up = (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    flush();
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  // ---------- exercise gaps ----------

  const typing = new Map(); // "page|n" -> timer
  function answer(pageId, n, value) {
    if (applyOp(board, { type: 'answer', pageId, n, value }, isHost ? 'host' : me())) redraw();
    const key = `${pageId}|${n}`;
    clearTimeout(typing.get(key));
    typing.set(key, setTimeout(() => {
      typing.delete(key);
      op({ type: 'answer', pageId, n, value });
    }, 150));
  }

  function renderForm() {
    const p = page();
    const ex = mayWrite() && p.exercise;
    const key = ex ? `${p.id}|${ex.id}|${isHost}` : '';
    if (key !== formKey) {
      formKey = key;
      fill(form, ex ? [
        h('p', { class: 'eyebrow' }, 'Write the answers'),
        ex.items.map((item) => {
          const count = ex.kind === 'order' ? 1 : gapCount(item);
          const inputs = Array.from({ length: count }, (_, i) => {
            const label = `Board item ${item.n}${count > 1 ? `, gap ${i + 1}` : ''}`;
            const read = () => (count > 1 ? inputs.map((x) => x.value) : inputs[0].value);
            const change = () => answer(p.id, item.n, read());
            return item.options?.length && count === 1
              ? h('select', { 'aria-label': label, dataset: { n: item.n, gap: i }, onchange: change },
                h('option', { value: '' }, '—'), item.options.map((o) => h('option', { value: o }, o)))
              : h('input', { type: 'text', 'aria-label': label, autocomplete: 'off', autocapitalize: 'off', maxlength: 200, dataset: { n: item.n, gap: i }, oninput: change });
          });
          return h('label', { class: 'boardgap' }, h('span', {}, `${item.n}.`), inputs);
        }),
        isHost ? button('✓ Check', () => {
          // Send anything still being typed before it is graded.
          setTimeout(() => op({ type: 'check', pageId: p.id }), 200);
        }, { class: 'btn primary checkboard' }) : null,
      ] : []);
    }
    for (const input of form.querySelectorAll('[data-n]')) {
      if (input === document.activeElement) continue;
      const item = p.exercise.items.find((i) => String(i.n) === input.dataset.n);
      input.value = [p.exercise.answers[item.n] ?? ''].flat()[Number(input.dataset.gap)] ?? '';
    }
  }

  // ---------- state ----------

  function refresh() {
    if (!board) return;
    const writer = board.writer && people().find((x) => x.id === board.writer);
    const write = mayWrite();
    banner.textContent = writer ? (writer.id === me() ? 'You are at the board' : `${writer.name} is at the board`) : '';
    banner.hidden = !writer;
    toolbar.hidden = !write;
    canvas.classList.toggle('writing', write);
    pageLabel.textContent = `Page ${board.page + 1} of ${board.pages.length}`;
    takeBack.hidden = !board.writer;
    showButton.textContent = board.shown ? '🙈 Hide from students' : '📺 Show to students';
    showButton.setAttribute('aria-pressed', String(board.shown));
    if (!page().items.some((i) => i.id === selected)) selected = null;
    removeImage.hidden = !selected;
    renderForm();
    redraw();
  }

  paintTools();
  const el = h('div', { class: 'board' }, banner, pages, toolbar, stage, form);

  return {
    el,
    get board() { return board; },
    set(next) {
      // Keep the stroke in progress if the teacher's other change arrives in the middle of it.
      if (drag && next && currentPage(next).id !== drag.pageId) drag = null;
      board = next;
      if (!board) drag = null;
      refresh();
    },
    apply({ op: change, by }) {
      if (!board || !applyOp(board, change, by)) return;
      if (change.type === 'answer') renderForm();
      redraw();
    },
    refresh,
    /** Put an uploaded picture on the current page. */
    addImage(src, width, height) {
      const ratio = width / height / RATIO; // in board fractions
      const hFit = Math.min(0.7, 0.6 / ratio);
      local({ type: 'add', pageId: page().id, item: { id: newId(), kind: 'image', src, x: 0.5 - (hFit * ratio) / 2, y: 0.5 - hFit / 2, w: hFit * ratio, h: hFit } });
      tool.kind = 'select';
      paintTools();
    },
  };
}
