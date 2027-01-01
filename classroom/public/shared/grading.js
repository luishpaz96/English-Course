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

// A gap may take the contraction alone: "'ll" is "will".
const BARE = { ll: ['will'], re: ['are'], ve: ['have'], m: ['am'], d: ['would', 'had'], s: ['is', 'has'] };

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
  const bare = /^'(ll|re|ve|m|d|s)(?=\s|$)/.exec(t);
  if (bare) t = t.slice(bare[0].length);
  let results = bare ? BARE[bare[1]] : [''];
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

// ---------- numbers, prices and times written in different ways ----------

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORDINALS = {
  first: 'one', second: 'two', third: 'three', fifth: 'five', eighth: 'eight', ninth: 'nine', twelfth: 'twelve',
  ...Object.fromEntries(TENS.slice(2).map((w) => [`${w.slice(0, -1)}ieth`, w])),
  ...Object.fromEntries([...ONES.filter((w) => !['one', 'two', 'three', 'five', 'eight', 'nine', 'twelve'].includes(w)), 'hundred', 'thousand'].map((w) => [`${w}th`, w])),
};

const suffix = (n) => (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

/** Number words (0–9999, ordinals too) as digits: "thirty-two" → "32", "fifth" → "5th". */
export function toDigits(s) {
  const words = s.replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/([a-z]+)-(?=([a-z]+))/g, (m, a, b) => ([a, b].every((w) => ONES.includes(w) || TENS.indexOf(w) >= 2 || w in ORDINALS || w === 'hundred') ? `${a} ` : m))
    .split(' ');
  const read = (i) => {
    const word = words[i] ?? '';
    const ordinal = Object.hasOwn(ORDINALS, word);
    const base = ordinal ? ORDINALS[word] : word;
    const ten = TENS.indexOf(base);
    const value = ten >= 2 ? ten * 10 : base === 'hundred' ? 100 : base === 'thousand' ? 1000 : ONES.indexOf(base);
    return { value, ordinal };
  };
  const out = [];
  for (let i = 0; i < words.length;) {
    let total = 0;
    let part = null; // the group below a thousand being read
    let ordinal = false;
    let j = i;
    for (; j < words.length && !ordinal; j++) {
      if (words[j] === 'and' && part !== null && part % 100 === 0 && read(j + 1).value > 0 && read(j + 1).value < 100) continue;
      if (words[j] === 'a' && part === null && !total && [100, 1000].includes(read(j + 1).value)) { part = 1; continue; }
      const w = read(j);
      if (w.value < 0) break;
      if (w.value === 1000) {
        if (total) break;
        total = (part ?? 1) * 1000;
        part = 0;
      } else if (w.value === 100) {
        if (part !== null && (part === 0 || part > 99)) break;
        part = (part ?? 1) * 100;
      } else if (part === null) part = w.value;
      else if (part % 100 === 0 && (part || total) && w.value > 0) part += w.value;
      else if (part % 100 >= 20 && part % 10 === 0 && w.value > 0 && w.value < 10) part += w.value;
      else break;
      ordinal = w.ordinal;
    }
    if (j === i) { out.push(words[i]); i += 1; continue; }
    const n = total + (part ?? 0);
    out.push(ordinal ? `${n}${suffix(n)}` : String(n));
    i = j;
  }
  return out.join(' ');
}

const CURRENCY = { $: 'usd', dollar: 'usd', dollars: 'usd', bucks: 'usd', '£': 'gbp', pound: 'gbp', pounds: 'gbp', '€': 'eur', euro: 'eur', euros: 'eur' };
const PRICE = /^([$£€])? ?(\d+)(?:[.,](\d{1,2}))? ?([$£€])?(?: ?(dollars?|bucks|pounds?|euros?))?(?:(?: and)? (\d{1,2})(?: ?(cents?|pence|p))?)?$/;

/** { cents, currency } for "$9.50", "9,50", "9 dollars 50", "nine fifty"…; otherwise null. */
function price(s) {
  const t = toDigits(normalize(s));
  const small = /^(\d{1,2}) ?(cents?|pence)$/.exec(t);
  if (small) return { cents: Number(small[1]), currency: null };
  const m = PRICE.exec(t);
  if (!m) return null;
  const [, before, whole, decimals, after, word, extra, unit] = m;
  if (extra && (decimals || (!word && !unit && extra.length < 2))) return null;
  return {
    cents: Number(whole) * 100 + Number(extra ?? (decimals ?? '').padEnd(2, '0')),
    currency: CURRENCY[before || after || word] ?? null,
  };
}

/** { at: minutes on a 12-hour clock, half: 'a'|'p'|null, clear } for "7:30", "half past seven"…; otherwise null. */
function clockTime(s) {
  let t = normalize(s);
  const half = /\b([ap])\.? ?m\.?$/.exec(t)?.[1] ?? null;
  t = toDigits(t.replace(/ ?\b[ap]\.? ?m\.?$/, '')).replace(/\ba quarter\b/, 'quarter');
  const at = (hour, minute, clear) => (hour >= 0 && hour <= 23 && minute >= 0 && minute < 60
    ? { at: (hour % 12) * 60 + minute, half, clear } : null);
  let m = /^(\d{1,2})[:.](\d\d)$/.exec(t);
  if (m) return at(+m[1], +m[2], t.includes(':'));
  m = /^(\d{1,2}) o'clock$/.exec(t);
  if (m) return at(+m[1], 0, true);
  m = /^(half|quarter|\d{1,2})(?: minutes?)? (past|to) (\d{1,2})$/.exec(t);
  if (m) {
    const minutes = m[1] === 'half' ? 30 : m[1] === 'quarter' ? 15 : +m[1];
    return m[2] === 'past' ? at(+m[3], minutes, true) : at((+m[3] + 11) % 12, 60 - minutes, true);
  }
  m = /^(\d{1,2})(?: (?:oh |0 )?(\d{1,2}))?$/.exec(t);
  return m ? at(+m[1], +(m[2] ?? 0), false) : null;
}

/** The same number, price or time written another way. */
function sameValue(given, key) {
  const k = price(key);
  if (k?.currency) {
    const g = price(given);
    if (g && g.cents === k.cents && (!g.currency || g.currency === k.currency)) return true;
  }
  const a = clockTime(given);
  const b = clockTime(key);
  if (a && b && (a.clear || b.clear) && a.at === b.at && (!a.half || !b.half || a.half === b.half)) return true;
  const right = variants(key).map(toDigits);
  return variants(given).map(toDigits).some((x) => right.includes(x));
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

/** "admitted (that) the" → with and without the words in parentheses. */
export function optionalForms(s) {
  let forms = [String(s)];
  for (let i = 0; i < 4; i++) {
    if (!forms.some((x) => /\([^()]*\)/.test(x))) break;
    forms = [...new Set(forms.flatMap((x) => {
      const m = /\(([^()]*)\)/.exec(x);
      if (!m) return [x];
      const head = x.slice(0, m.index);
      const tail = x.slice(m.index + m[0].length);
      return [head + m[1] + tail, head + tail];
    }))];
  }
  return forms.map((x) => x.replace(/\s+/g, ' ').replace(/ ([.,!?;:])/g, '$1').trim());
}

const keyVariants = (expected) => optionalForms(expected).flatMap(variants);

/**
 * Compare what was typed with one accepted answer. Copying the prompt is not an answer:
 * in "3 → ___" (write it in words) typing "3" does not count as "three".
 */
export function compareAnswer(given, expected, prompt = '') {
  const g = variants(given);
  const e = keyVariants(expected);
  if (!normalize(given)) return 'wrong';
  if (g.some((x) => e.includes(x))) return 'correct';
  const typed = normalize(given);
  const copied = ` ${normalize(prompt).replace(/[,;!?()]|\.(?!\d)/g, ' ').replace(/\s+/g, ' ')} `.includes(` ${typed} `);
  if (!copied && optionalForms(expected).some((form) => sameValue(given, form))) return 'correct';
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

const plainWords = (s) => normalize(s).replace(/[,.;:!?]/g, '').split(' ').filter(Boolean);

/**
 * Did they type the right answer plus words already printed next to the gap?
 * "I ___ (finish)" with key "'ll have finished": "I'll have finished".
 */
function repeatsPrompt(given, key, before = '', after = '') {
  const [pre, post] = [before, after].map((s) => plainWords(s.replace(/\([^()]*\)/g, ' ')));
  const typed = plainWords(given).join(' ');
  for (let i = 0; i <= pre.length; i++) {
    for (let j = 0; j <= post.length; j++) {
      if (!i && !j) continue;
      let whole = pre.slice(pre.length - i).join(' ');
      // "I" + "'ll" is one word.
      whole += (/^('|n't)/.test(key) || !whole ? '' : ' ') + plainWords(key).join(' ');
      whole = [whole, ...post.slice(0, j)].join(' ');
      if (compareAnswer(typed, whole) === 'correct') return true;
    }
  }
  return false;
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
      const k = keyVariants(key);
      if (compareAnswer(given, key, item.prompt) === 'correct') return { status: 'correct' };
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
  const around = kind === 'gap' ? String(item.prompt ?? '').split(/_{3,}/) : [];
  const extraWords = (typed, keys, i) => around.length > i + 1
    && keys.some((k) => optionalForms(k).some((form) => repeatsPrompt(typed, form, around[i], around[i + 1])));
  const NOTE = 'Write only the missing words';
  if (count === 1) {
    const given = Array.isArray(value) ? value.join(' ') : value;
    const keys = answers.flatMap((a) => (kind === 'order' ? [a] : alternatives(a)));
    const status = best(keys.map((k) => compareAnswer(given, k, item.prompt)));
    return status === 'wrong' && extraWords(given, keys, 0) ? { status: 'close', note: NOTE } : { status };
  }

  const values = Array.isArray(value) ? value : String(value).split('|');
  let repeated = false;
  const gaps = Array.from({ length: count }, (_, i) => {
    const keys = answers.flatMap((a) => alternatives(String(a).split('|')[i] ?? ''));
    if (!keys.length) return 'pending';
    const status = best(keys.map((k) => compareAnswer(values[i] ?? '', k, item.prompt)));
    if (status !== 'wrong' || !extraWords(values[i] ?? '', keys, i)) return status;
    repeated = true;
    return 'close';
  });
  return { status: worst(gaps), gaps, ...(repeated ? { note: NOTE } : {}) };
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

// ---------- pronunciation (SPEC §9) ----------

const ORDINAL_WORDS = { 1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth' };

export function numberWords(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${numberWords(n % 100)}` : ''}`;
  if (n >= 1900 && n < 2100 && n % 1000 >= 10) return `${numberWords(Math.floor(n / 100))} ${numberWords(n % 100)}`;
  if (n < 1_000_000) return `${numberWords(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${numberWords(n % 1000)}` : ''}`;
  return String(n);
}

const ordinal = (n) => {
  if (ORDINAL_WORDS[n]) return ORDINAL_WORDS[n];
  if (n > 20 && n % 10) return `${TENS[Math.floor(n / 10)]} ${ordinal(n % 10)}`;
  const word = numberWords(n);
  return word.endsWith('y') ? `${word.slice(0, -1)}ieth` : `${word}th`;
};

/** Spell out numbers, money and times the way a recogniser may have written them as digits. */
function spoken(text) {
  return String(text)
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/([$£€])\s?(\d+)/g, (m, c, n) => `${n} ${c === '$' ? 'dollars' : c === '£' ? 'pounds' : 'euros'}`)
    .replace(/(\d+):(\d\d)/g, (m, h, min) => `${h} ${min === '00' ? "o'clock" : min < 10 ? `oh ${Number(min)}` : min}`)
    .replace(/(\d+)%/g, '$1 percent')
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, (m, n) => ordinal(Number(n)))
    .replace(/\d+/g, (n) => numberWords(Number(n)));
}

const tokens = (s) => spoken(s).toLowerCase().replace(/[‘’]/g, "'").split(/[^\p{L}']+/u)
  .map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);

/** Each printed word with the ways it can be heard ("I'm" → [["i","am"]]). */
function targetWords(target) {
  return String(target).replace(/[↗↘]/g, '').split(/[\s—–]+|-(?=\p{L})/u)
    .filter((w) => /[\p{L}\d]/u.test(w))
    .map((word) => ({ word, forms: [...new Set(variants(word).map((v) => tokens(v).join(' ')))].map((v) => v.split(' ')) }));
}

function alignScore(words, heard) {
  const present = new Set(heard);
  const flat = [];
  words.forEach((w, index) => {
    const form = w.forms.reduce((a, b) => (b.filter((t) => present.has(t)).length > a.filter((t) => present.has(t)).length ? b : a));
    for (const token of form) flat.push({ token, index });
  });
  const rows = flat.length + 1;
  const cols = heard.length + 1;
  const d = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (flat[i - 1].token === heard[j - 1] ? 0 : 1));
    }
  }
  const marks = words.map(() => ({ ok: 0, missing: 0, total: 0 }));
  let extra = 0;
  let i = flat.length;
  let j = heard.length;
  while (i > 0 || j > 0) {
    const cost = i > 0 && j > 0 ? (flat[i - 1].token === heard[j - 1] ? 0 : 1) : null;
    if (cost !== null && d[i][j] === d[i - 1][j - 1] + cost) {
      const m = marks[flat[i - 1].index];
      m.total += 1;
      if (!cost) m.ok += 1;
      i -= 1;
      j -= 1;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      const m = marks[flat[i - 1].index];
      m.total += 1;
      m.missing += 1;
      i -= 1;
    } else {
      extra += 1;
      j -= 1;
    }
  }
  const result = words.map((w, k) => ({
    word: w.word,
    status: marks[k].ok === marks[k].total ? 'correct' : marks[k].missing === marks[k].total ? 'missing' : 'wrong',
  }));
  const right = result.filter((w) => w.status === 'correct').length;
  const score = words.length ? Math.round((100 * right) / (words.length + extra * 0.5)) : 0;
  return { score, words: result };
}

/** Pick the recogniser's best guess and mark every word of the target sentence. */
export function scorePronunciation(target, alternatives = []) {
  const words = targetWords(target);
  let top = { score: 0, heard: '', words: words.map((w) => ({ word: w.word, status: 'missing' })) };
  for (const heard of alternatives) {
    const result = alignScore(words, tokens(variants(heard)[0]));
    if (!top.heard || result.score > top.score) top = { ...result, heard: String(heard) };
  }
  return top;
}

// ---------- exam totals ----------

/** A part with nothing to auto-grade (writing, speaking) gets its points from the teacher. */
export const scoredByTeacher = (sheet, part) => sheet.columns.every((c) => c.part !== part || c.manual);

/** { total, max, parts: [points per part] } for one student in an exam sheet. */
export function examTotals(sheet, studentId) {
  const parts = (sheet.parts || []).map((part, p) => {
    if (scoredByTeacher(sheet, p)) return sheet.scores[studentId]?.[p] ?? 0;
    const own = sheet.columns.filter((c) => c.part === p);
    const t = tally(own.map((c) => sheet.students[studentId]?.[c.sectionId]?.items[c.n]));
    return (part.points * (t.correct + t.close / 2)) / own.length;
  });
  const round = (x) => Math.round(x * 10) / 10;
  return {
    total: round(parts.reduce((a, b) => a + b, 0)),
    max: (sheet.parts || []).reduce((a, p) => a + p.points, 0),
    parts: parts.map(round),
  };
}
