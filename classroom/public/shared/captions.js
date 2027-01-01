// Subtitle overlay: the last two lines, fading after a few seconds.
import { h, fill } from './dom.js';

export function createCaptions() {
  const el = h('div', { class: 'captions', 'aria-live': 'polite', 'aria-label': 'Live captions', hidden: true });
  let lines = [];

  const draw = () => {
    el.hidden = !lines.length;
    fill(el, lines.map((l) => h('p', { class: l.final ? '' : 'interim' }, h('strong', {}, `${l.name}: `), l.text)));
  };

  setInterval(() => {
    const kept = lines.filter((l) => Date.now() - l.at < 6000);
    if (kept.length !== lines.length) { lines = kept; draw(); }
  }, 500);

  return {
    el,
    add(caption) {
      const line = { ...caption, at: Date.now() };
      // The words still being spoken replace the speaker's previous unfinished line.
      const open = lines.findIndex((l) => l.from === caption.from && !l.final);
      if (open >= 0) lines[open] = line;
      else lines.push(line);
      lines = lines.slice(-2);
      draw();
    },
    clear() { lines = []; draw(); },
  };
}
