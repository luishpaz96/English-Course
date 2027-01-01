// Read views for every section type (CONTENT_SCHEMA §2).
import { h } from './dom.js';
import { md } from './markdown.js';
import { renderExercise } from './exercise.js';

export const SECTION_LABELS = {
  vocab: 'Vocabulary', grammar: 'Grammar', pron: 'Pronunciation', tips: 'Common mistakes', speaking: 'Speaking',
  culture: 'Culture', explain: 'Watch & Explain', text: 'Reading material', exercise: 'Exercise', reading: 'Reading',
  listening: 'Listening', dialogue: 'Real life · Dialogue', roleplay: 'Real life · Role-play', writing: 'Writing',
  media: 'Watch & listen', homework: 'Homework',
};

export const sectionTitle = (s) => s.title
  ? s.title
  : s.type === 'exercise' ? `Exercise ${s.number ?? ''}`.trim() : SECTION_LABELS[s.type] || s.type;

const audioPlayer = (src) => (src && !/^[a-z]+:|^\/\//i.test(src)
  ? h('audio', { controls: true, preload: 'none', src: `/${src.replace(/^\/+/, '')}` }) : null);

const list = (items, tag = 'ul') => h(tag, {}, (items || []).map((x) => h('li', {}, md(x, { inline: true }))));

const block = (title, content) => [h('h4', {}, title), content];

function vocab(s) {
  const examples = s.items.some((i) => i.example);
  return h('table', { class: 'vocab' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Word or phrase'), h('th', {}, 'Meaning'), examples ? h('th', {}, 'Example') : null)),
    h('tbody', {}, s.items.map((i) => h('tr', {},
      h('th', { scope: 'row' }, md(i.term, { inline: true })),
      h('td', {}, md(i.gloss, { inline: true })),
      examples ? h('td', {}, md(i.example, { inline: true })) : null))));
}

const speakerSides = (lines) => {
  const names = [...new Set(lines.filter((l) => l.speaker).map((l) => l.speaker))];
  return (name) => names.indexOf(name) % 2;
};

function dialogue(s) {
  const side = speakerSides(s.lines || []);
  return [
    s.setting ? h('p', { class: 'setting' }, md(s.setting, { inline: true })) : null,
    audioPlayer(s.audio),
    h('ol', { class: 'chat' }, (s.lines || []).map((line) => (line.note
      ? h('li', { class: 'note' }, line.note)
      : h('li', { class: `bubble side${side(line.speaker)}` },
        h('span', { class: 'who' }, line.speaker), md(line.text, { inline: true }))))),
    s.notice ? h('aside', { class: 'notice' }, h('strong', {}, 'Notice'), md(s.notice)) : null,
  ];
}

export function secretCard(secret) {
  if (!secret) return null;
  return h('aside', { class: 'secret' },
    h('h4', {}, '🔒 Secret card (only you can see this)'),
    secret.them ? md(`**You are:** ${secret.them}`) : null,
    secret.twists?.length ? block('Twists', list(secret.twists)) : null,
    secret.check?.length ? block('Success checklist', list(secret.check)) : null);
}

function roleplay(s) {
  return [
    s.situation ? block('Situation', md(s.situation)) : null,
    s.you ? block('You are', md(s.you)) : null,
    s.goals?.length ? block('Your goals', list(s.goals)) : null,
    s.moves?.length ? block('Useful phrases', h('ul', { class: 'bank' }, s.moves.map((m) => h('li', {}, md(m, { inline: true }))))) : null,
    s.swap ? block('Swap roles', md(s.swap)) : null,
    secretCard(s.secret),
  ];
}

const MEDIA_ICONS = { yt: '▶', movie: '🎬', series: '📺', song: '🎵', podcast: '🎧', book: '📖', web: '🌐' };

function media(s) {
  return h('ul', { class: 'media' }, (s.items || []).map((item) => {
    const link = item.kind === 'yt'
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(item.query || item.title)}`
      : item.kind === 'web' && /^https?:\/\//i.test(item.url || '') ? item.url : null;
    return h('li', {},
      h('span', { class: 'icon', 'aria-hidden': 'true' }, MEDIA_ICONS[item.kind] || '•'),
      h('div', {},
        h('strong', {}, item.title || item.query),
        item.note ? md(item.note) : null,
        link ? h('a', { class: 'btn small', href: link, target: '_blank', rel: 'noopener noreferrer' },
          item.kind === 'yt' ? 'Search on YouTube' : 'Open website') : null));
  }));
}

/**
 * @param section
 * @param ctx { exercise(exercise) -> Element } — how to draw gradable exercises (defaults to a read-only key)
 */
export function renderSectionBody(section, ctx = {}) {
  const exercise = ctx.exercise || ((e) => renderExercise(e, { readOnly: true, key: true }));
  switch (section.type) {
    case 'vocab': return vocab(section);
    case 'exercise': return exercise(section);
    case 'reading':
    case 'listening': return [
      audioPlayer(section.audio),
      section.body ? md(section.body) : h('p', { class: 'muted' }, 'Listen to your teacher. The script is hidden for now.'),
      section.questions ? exercise(section.questions) : null,
    ];
    case 'dialogue': return dialogue(section);
    case 'roleplay': return roleplay(section);
    case 'writing': return [md(section.body), section.model ? h('aside', { class: 'secret' }, h('h4', {}, 'Model answer'), md(section.model)) : null];
    case 'media': return media(section);
    case 'homework': return h('ul', { class: 'homework' }, (section.items || []).map((x) => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), md(x, { inline: true })))));
    default: return md(section.body);
  }
}

export function renderSection(section, ctx) {
  return h('article', { class: `card section type-${section.type}`, dataset: { section: section.id } },
    section.type === 'exercise' ? null : h('p', { class: 'eyebrow' }, SECTION_LABELS[section.type] || section.type),
    section.type === 'exercise' ? null : h('h2', {}, md(sectionTitle(section), { inline: true })),
    renderSectionBody(section, ctx));
}
