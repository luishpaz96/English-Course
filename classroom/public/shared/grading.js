// Grading rules (SPEC §10). Isomorphic: the same file runs in the browser and in Node.

const MAX_VARIANTS = 64;

export function normalize(s) {
  let t = String(s ?? '')
    .toLowerCase()
    .replace(/[‘’‚‛′´`]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
  let previous;
  do {
    previous = t;
    t = t.replace(/^[\s.,!?;:¡¿()[\]"—–-]+/, '').replace(/[\s.,!?;:()[\]"—–-]+$/, '');
    if (t.length > 1 && t.startsWith("'") && t.endsWith("'")) t = t.slice(1, -1);
  } while (t !== previous);
  return t.replace(/ ([.,!?;:])/g, '$1');
}

const S_HOSTS = 'it|he|she|that|there|here|what|who|where|how|when|why';
const NEGATIVES = {
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not',
  "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not',
  "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not',
  "mustn't": 'must not', "needn't": 'need not', "mightn't": 'might not',
  "won't": 'will not', "can't": 'can not', "shan't": 'shall not',
};

/** All the expanded spellings of a normalised string ("I'd" → "i would" and "i had"). */
export function variants(s) {
  let t = normalize(s).replace(/\bcannot\b/g, 'can not');
  t = t.replace(/\b[a-z]+n't\b/g, (w) => NEGATIVES[w] ?? w);
  t = t
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\blet's\b/g, 'let us')
    .replace(/([a-z])'re\b/g, '$1 are')
    .replace(/([a-z])'ve\b/g, '$1 have')
    .replace(/([a-z])'ll\b/g, '$1 will');

  // 'd and 's are ambiguous, so keep every reading.
  const pattern = new RegExp(`\\b(${S_HOSTS})'s\\b|([a-z])'d\\b`, 'g');
  let results = [''];
  let last = 0;
  for (const m of t.matchAll(pattern)) {
    const head = t.slice(last, m.index);
    const options = m[1] ? [`${m[1]} is`, `${m[1]} has`] : [`${m[2]} would`, `${m[2]} had`];
    results = results.flatMap((r) => options.map((o) => r + head + o)).slice(0, MAX_VARIANTS);
    last = m.index + m[0].length;
  }
  const tail = t.slice(last);
  return results.map((r) => r + tail);
}

/** Damerau–Levenshtein distance (with adjacent transpositions). */
export function distance(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d = Array.from({ length: rows }, (_, i) => {
    const row = new Array(cols).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j < cols; j++) d[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

export function similarity(a, b) {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - distance(a, b) / longest;
}

const LONG_ANSWER = 20;
const RANK = { correct: 0, close: 1, pending: 2, wrong: 3 };

/** Compare what was typed with one accepted answer. */
export function compareAnswer(given, expected) {
  const g = variants(given);
  const e = variants(expected);
  if (!normalize(given)) return 'wrong';
  if (g.some((x) => e.includes(x))) return 'correct';
  for (const x of g) {
    for (const y of e) {
      // Digits are never "typos": 1990 is not nearly 1991.
      if (x.replace(/\D/g, '') !== y.replace(/\D/g, '')) continue;
      const letters = y.replace(/[^\p{L}]/gu, '').length;
      if (letters >= 4 && distance(x, y) <= 1) return 'close';
      if (y.length >= LONG_ANSWER && similarity(x, y) >= 0.9) return 'close';
    }
  }
  return 'wrong';
}

const alternatives = (s) => String(s).split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean);
const best = (statuses) => statuses.reduce((a, b) => (RANK[b] < RANK[a] ? b : a), 'wrong');
const worst = (statuses) => statuses.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'correct');

/** Number of gaps an item has (used to draw the inputs and to split answers). */
export function gapCount(item) {
  const inPrompt = (String(item?.prompt ?? '').match(/_{3,}/g) || []).length;
  const inAnswer = String(item?.answers?.[0] ?? '').split('|').length;
  return Math.max(1, inPrompt || inAnswer);
}

const isEmpty = (value) => (Array.isArray(value) ? value.every((v) => !String(v ?? '').trim()) : !String(value ?? '').trim());

const truthValue = (s) => {
  const t = normalize(s);
  if (t === 't' || t === 'true') return 'T';
  if (t === 'f' || t === 'false') return 'F';
  return t;
};

/**
 * Grade one item.
 * @param item  { prompt, answers, options }
 * @param value string, or an array with one string per gap
 * @param opts  { kind, grading }
 * @returns { status: 'correct'|'close'|'wrong'|'pending', gaps?: status[] }
 */
export function gradeItem(item, value, { kind = 'gap', grading = 'auto' } = {}) {
  const answers = (item?.answers || []).filter((a) => String(a).trim());
  if (grading === 'teacher' || kind === 'open' || answers.length === 0) return { status: 'pending' };

  if (kind === 'transform') {
    const given = Array.isArray(value) ? value.join(' ') : String(value ?? '');
    if (!normalize(given)) return { status: 'pending' };
    const keys = answers.flatMap((a) => [a, ...alternatives(a)]);
    const g = variants(given);
    let top = 0;
    for (const key of keys) {
      const k = variants(key);
      if (g.some((x) => k.includes(x))) return { status: 'correct' };
      for (const x of g) for (const y of k) top = Math.max(top, similarity(x, y));
    }
    return { status: top >= 0.8 ? 'close' : 'pending' };
  }

  if (isEmpty(value)) return { status: 'wrong' };

  // A multiple-choice cloze gap carries its own options and is graded like a choice.
  if (kind === 'choice' || kind === 'match' || kind === 'truefalse' || (kind === 'cloze' && item.options?.length)) {
    const canon = kind === 'truefalse' ? truthValue : normalize;
    const options = (item.options || []).map(canon);
    // An option may itself contain " / ", so only split keys that are not an option as printed.
    const keys = answers.flatMap((a) => (options.includes(canon(a)) ? [a] : [a, ...alternatives(a)])).map(canon);
    return { status: keys.includes(canon(Array.isArray(value) ? value[0] : value)) ? 'correct' : 'wrong' };
  }

  const count = kind === 'order' ? 1 : gapCount(item);
  if (count === 1) {
    const given = Array.isArray(value) ? value.join(' ') : value;
    const keys = answers.flatMap((a) => (kind === 'order' ? [a] : alternatives(a)));
    return { status: best(keys.map((k) => compareAnswer(given, k))) };
  }

  const values = Array.isArray(value) ? value : String(value).split('|');
  const gaps = Array.from({ length: count }, (_, i) => {
    const keys = answers.flatMap((a) => alternatives(String(a).split('|')[i] ?? ''));
    return keys.length ? best(keys.map((k) => compareAnswer(values[i] ?? '', k))) : 'pending';
  });
  return { status: worst(gaps), gaps };
}

/** Grade several items of an exercise. `answers` is { n: value }. */
export function gradeExercise(exercise, answers = {}, { includeMissing = false } = {}) {
  const out = {};
  for (const item of exercise.items || []) {
    const has = Object.prototype.hasOwnProperty.call(answers, item.n);
    if (!has && !includeMissing) continue;
    out[item.n] = gradeItem(item, has ? answers[item.n] : '', exercise);
  }
  return out;
}

/** { correct, close, wrong, pending, total } for a list of result records. */
export function tally(records) {
  const out = { correct: 0, close: 0, wrong: 0, pending: 0, total: 0 };
  for (const r of records) {
    if (!r || !(r.status in out)) continue;
    out[r.status] += 1;
    out.total += 1;
  }
  return out;
}
