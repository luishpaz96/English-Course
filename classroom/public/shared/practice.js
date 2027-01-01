// The card attached to a breakout room: a role-play, or sentences to practise aloud.
import { h } from './dom.js';
import { md } from './markdown.js';
import { renderSection } from './sections.js';
import { renderPronunciation } from './pron-view.js';

export function practiceSentences(section) {
  if (section.type === 'dialogue') return (section.lines || []).filter((l) => l.text).map((l) => l.text);
  return (section.items || []).map((i) => i.example || i.term).filter(Boolean);
}

export function renderPractice({ kind, section, id, items }, pronunciation) {
  if (kind === 'roleplay') return renderSection(section);
  if (id && items?.length && pronunciation) {
    return renderPronunciation({ ...pronunciation, activityId: id, title: section.title || 'Practise aloud', items });
  }
  return h('article', { class: 'card', dataset: { section: section.id } },
    h('p', { class: 'eyebrow' }, 'Pronunciation list'),
    h('h2', {}, md(section.title || 'Practise aloud', { inline: true })),
    h('p', { class: 'muted' }, 'Take turns saying each sentence.'),
    h('ol', { class: 'sentences' }, practiceSentences(section).map((s) => h('li', {}, md(s, { inline: true })))));
}
