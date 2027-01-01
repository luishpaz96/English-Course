// Paints one board page on a canvas: pictures and exercise text below, ink above
// (so the eraser removes ink only). The layout is the same on every device.
import { gapCount } from './grading.js';

export const RATIO = 1.6; // width / height

const images = new Map(); // src -> Image

function picture(src, onLoad) {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.addEventListener('load', () => onLoad());
    img.src = src;
    images.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

/** Break text by character count, so lines are identical on every screen. */
export function wrap(text, length) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + word.length + 1 > length) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Markdown emphasis goes; the underscores of a gap stay.
const plain = (s) => String(s ?? '').replace(/\*\*|`|(?<!_)__(?!_)/g, '');
const MARK = { correct: ['✓', '#15803d'], close: ['≈', '#b45309'], wrong: ['✗', '#b91c1c'], pending: ['…', '#64748b'] };

/** A prompt with what has been typed written into its gaps. */
export function filled(item, value) {
  const values = [value ?? ''].flat();
  let i = 0;
  const text = plain(item.prompt).replace(/_{3,}/g, () => {
    const v = values[i++];
    return v ? `[ ${v} ]` : '________';
  });
  if (i) return text;
  return values[0] ? `${text}  →  ${values.join(', ')}` : `${text}  ________`;
}

function drawExercise(ctx, exercise, w, h) {
  let y = h * 0.07;
  const line = (text, { size = 0.036, color = '#1f2937', bold = false, x = 0.04 } = {}) => {
    ctx.font = `${bold ? '700 ' : ''}${Math.round(h * size)}px system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(text, w * x, y, w * (0.95 - x));
    y += h * size * 1.45;
  };
  ctx.textBaseline = 'alphabetic';
  line(plain(exercise.title), { size: 0.044, bold: true });
  if (exercise.bank.length) line(exercise.bank.map(plain).join('   ·   '), { size: 0.03, color: '#1d4ed8' });
  if (exercise.text) for (const text of wrap(plain(exercise.text), 95).slice(0, 10)) line(text, { size: 0.028, color: '#475569' });
  const step = Math.max(0, (h * 0.96 - y) / exercise.items.length);
  const top = y;
  exercise.items.forEach((item, index) => {
    y = top + step * index + h * 0.04;
    const [symbol, color] = MARK[exercise.marks[item.n]] || [];
    if (symbol) {
      const at = y;
      line(symbol, { size: 0.05, color, bold: true, x: 0.012 });
      y = at;
    }
    const value = exercise.answers[item.n];
    const prompt = gapCount(item) > 1 || item.prompt ? filled(item, value) : [value ?? '________'].flat().join(', ');
    for (const [i, text] of wrap(`${item.n}. ${prompt}`, 80).slice(0, 2).entries()) line(text, { x: i ? 0.07 : 0.045 });
    if (item.options?.length) line(item.options.map(plain).join('    /    '), { size: 0.028, color: '#1d4ed8', x: 0.07 });
  });
}

const widthOf = (item, w, pressure) => Math.max(1, item.size * w * (pressure === undefined ? 1 : 0.4 + pressure * 1.2));

function drawStroke(ctx, item, w, h) {
  const pts = item.points;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = item.kind === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = item.kind === 'highlighter' ? 0.35 : 1;
  ctx.strokeStyle = item.color;
  const path = (from, to) => {
    ctx.beginPath();
    ctx.moveTo(pts[from][0] * w, pts[from][1] * h);
    if (from === to) ctx.lineTo(pts[from][0] * w + 0.1, pts[from][1] * h);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
    ctx.stroke();
  };
  // A stylus gives a pressure per point: then each segment has its own width.
  if (pts[0].length === 3 && item.kind === 'pen' && pts.length > 1) {
    for (let i = 1; i < pts.length; i++) {
      ctx.lineWidth = widthOf(item, w, pts[i][2]);
      path(i - 1, i);
    }
  } else {
    ctx.lineWidth = widthOf(item, w);
    path(0, pts.length - 1);
  }
}

function drawShape(ctx, item, w, h) {
  const [x1, y1] = [item.a[0] * w, item.a[1] * h];
  const [x2, y2] = [item.b[0] * w, item.b[1] * h];
  ctx.strokeStyle = item.color;
  ctx.lineWidth = widthOf(item, w);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (item.kind === 'rect') ctx.rect(x1, y1, x2 - x1, y2 - y1);
  else if (item.kind === 'ellipse') ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
  else {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    if (item.kind === 'arrow') {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(12, ctx.lineWidth * 4);
      for (const side of [-1, 1]) {
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + side * 0.45), y2 - head * Math.sin(angle + side * 0.45));
      }
    }
  }
  ctx.stroke();
}

const ink = document.createElement('canvas');

export function drawPage(canvas, page, { onLoad = () => {}, selected = null } = {}) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  for (const item of page.items) {
    if (item.kind !== 'image') continue;
    const img = picture(item.src, onLoad);
    if (img) ctx.drawImage(img, item.x * w, item.y * h, item.w * w, item.h * h);
  }
  if (page.exercise) drawExercise(ctx, page.exercise, w, h);

  ink.width = w;
  ink.height = h;
  const layer = ink.getContext('2d');
  for (const item of page.items) {
    layer.save();
    if (item.points) drawStroke(layer, item, w, h);
    else if (item.a) drawShape(layer, item, w, h);
    else if (item.kind === 'text') {
      layer.fillStyle = item.color;
      layer.font = `${Math.round(h * (0.025 + item.size * 2.5))}px system-ui, sans-serif`;
      layer.textBaseline = 'top';
      item.text.split('\n').forEach((text, i) => layer.fillText(text, item.x * w, item.y * h + i * h * (0.03 + item.size * 3)));
    }
    layer.restore();
  }
  ctx.drawImage(ink, 0, 0);

  const frame = selected && page.items.find((i) => i.id === selected);
  if (frame) {
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.strokeRect(frame.x * w, frame.y * h, frame.w * w, frame.h * h);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect((frame.x + frame.w) * w - 9, (frame.y + frame.h) * h - 9, 18, 18);
  }
}
