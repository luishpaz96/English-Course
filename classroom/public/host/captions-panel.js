// "Captions" tab: switch captions on and read or download the transcript.
import { h, fill } from '../shared/dom.js';
import { recognitionSupported, NOTICE } from '../shared/speech.js';
import { state } from './state.js';

let view = null;
const clockTime = (ms) => new Date(ms).toLocaleTimeString('en-GB');
export const transcriptText = () => state.transcript.map((e) => `[${clockTime(e.time)}] ${e.name}: ${e.text}`).join('\r\n');

export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function captionsPanel() {
  if (!view) {
    const list = h('ol', { class: 'transcript' });
    const save = h('button', {
      type: 'button', class: 'btn small',
      onclick: () => download(`transcript-${new Date().toISOString().slice(0, 10)}.txt`, transcriptText()),
    }, '⬇ Download transcript (.txt)');
    view = {
      list, save, count: -1,
      root: h('div', { class: 'card', id: 'transcript' },
        h('p', { class: 'muted' }, recognitionSupported()
          ? `Turn on “Live captions” in the top bar. Speech is recognised on the speaker’s own device. ${NOTICE}`
          : NOTICE),
        save, list),
    };
  }
  if (view.count !== state.transcript.length || view.last !== state.transcript.at(-1)) {
    view.count = state.transcript.length;
    view.last = state.transcript.at(-1);
    view.save.disabled = !state.transcript.length;
    fill(view.list, state.transcript.slice(-200).map((e) => h('li', {}, h('span', { class: 'muted' }, `${clockTime(e.time)} `), h('strong', {}, `${e.name}: `), e.text)));
    view.list.scrollTop = view.list.scrollHeight;
  }
  return view.root;
}
