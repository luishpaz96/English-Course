// Light Markdown from the content files. Raw HTML is shown as text, never interpreted.
import { Marked } from '../vendor/marked.esm.js';
import { h } from './dom.js';

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const marked = new Marked({ gfm: true, breaks: true });
marked.use({
  renderer: {
    html({ text }) { return escape(text); },
    image({ text }) { return escape(text); },
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!/^https?:\/\//i.test(href)) return label;
      return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
  },
});

export function md(text, { inline = false } = {}) {
  const el = h(inline ? 'span' : 'div', { class: 'md' });
  el.innerHTML = inline ? marked.parseInline(String(text ?? '')) : marked.parse(String(text ?? ''));
  return el;
}
