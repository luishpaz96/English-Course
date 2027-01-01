// Sentences for pronunciation practice, taken from a section of the unit (SPEC §9).
const plain = (s) => String(s ?? '')
  .replace(/[*_`↗↘]/g, '')
  .replace(/\([^()]*\)/g, ' ')
  .replace(/…|\.\.\./g, ' ')
  .replace(/\s+/g, ' ')
  .replace(/ ([.,!?;:])/g, '$1')
  .trim();

/** "on a whim / on impulse" → "on impulse": one thing to say, not two with a slash. */
const oneForm = (s) => {
  const parts = String(s).split(/\s+\/\s+/);
  return parts[parts.length - 1];
};

function fromMarkdown(body) {
  // Prefer the italic examples; otherwise the words in the tables and lists.
  const italics = [...String(body || '').matchAll(/(?<![*\w])\*(?!\*)([^*\n]+)\*(?![*\w])/g)]
    .flatMap((m) => m[1].split('·'))
    .map(plain)
    .filter((s) => s.split(' ').length >= 2 && !/→|\+/.test(s));
  if (italics.length) return italics;
  return String(body || '').split('\n').flatMap((line) => {
    if (/^\s*\|/.test(line)) {
      if (/^[\s|:-]+$/.test(line)) return [];
      return line.split('|').slice(1, -1).flatMap((cell) => cell.split('·'));
    }
    const item = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(line);
    return item ? [item[1]] : [];
  }).map(plain).filter((s) => /\p{L}{2}/u.test(s));
}

/** -> [{ itemId, text, speaker?, audio?, start?, end? }] */
export function practiceItems(section, custom = null) {
  let items = [];
  if (custom) items = custom.map((text) => ({ text: plain(text) }));
  else if (section?.type === 'dialogue') {
    items = (section.lines || []).flatMap((line, i) => {
      if (!line.speaker || !line.text) return [];
      const cue = section.cues?.find((c) => c.line === i);
      const text = plain(line.text.replace(/…|\.\.\./g, ' '));
      return [{ text, speaker: line.speaker, ...(cue && section.audio ? { audio: section.audio, start: cue.start, end: cue.end } : {}) }];
    });
  } else if (section?.type === 'vocab') items = (section.items || []).map((i) => ({ text: plain(oneForm(i.term)) }));
  else if (section?.type === 'pron') {
    // The headings of a table ("Verb / noun") are not something to say.
    const body = String(section.body || '').replace(/^\s*\|[^\n]*\n(?=\s*\|[\s|:-]+\n)/gm, '');
    items = fromMarkdown(body).map((text) => ({ text }));
  }
  const seen = new Set();
  return items.filter((i) => i.text && !seen.has(i.text) && seen.add(i.text)).slice(0, 60)
    .map((item, i) => ({ itemId: `p${i + 1}`, ...item }));
}

export const PRACTICE_TYPES = ['dialogue', 'vocab', 'pron'];
