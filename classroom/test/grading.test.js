import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, variants, distance, compareAnswer, gradeItem, gradeExercise, gapCount, tally } from '../public/shared/grading.js';
import * as server from '../server/grading.js';

const grade = (answers, value, opts, extra = {}) => gradeItem({ prompt: '___', answers, ...extra }, value, opts).status;

test('server and browser share one implementation', () => assert.equal(server.gradeItem, gradeItem));

test('normalize: case, spaces, quotes, surrounding punctuation, ellipses', () => {
  assert.equal(normalize('  Mind   You, '), 'mind you');
  assert.equal(normalize('I’m “here”.'), 'i\'m "here');
  assert.equal(normalize('"Yes!"'), 'yes');
  assert.equal(normalize("'hello'"), 'hello');
  assert.equal(normalize('Well…'), normalize('Well...'));
  assert.equal(compareAnswer('I was…', 'I was...'), 'correct');
});

test('contractions are equivalent', () => {
  const pairs = [
    ["I'm", 'I am'], ["don't", 'do not'], ["can't", 'cannot'], ['can not', 'cannot'], ["won't", 'will not'],
    ["it's", 'it is'], ["they're", 'they are'], ["we've", 'we have'], ["you'll", 'you will'],
    ["I'd go", 'I would go'], ["I'd gone", 'I had gone'], ["isn't", 'is not'], ["didn't", 'did not'], ['he’s got', 'he has got'],
  ];
  for (const [a, b] of pairs) assert.equal(compareAnswer(a, b), 'correct', `${a} = ${b}`);
  assert.ok(!variants("Tom's car").includes('tom is car'), 'possessive is not expanded');
});

test('distance counts transpositions as one', () => {
  assert.equal(distance('form', 'from'), 1);
  assert.equal(distance('kitten', 'sitting'), 3);
});

test('close: one typo in words of four letters or more, or very similar long answers', () => {
  assert.equal(compareAnswer('becuse', 'because'), 'close');
  assert.equal(compareAnswer('frist', 'first'), 'close');
  assert.equal(compareAnswer('ar', 'am'), 'wrong');
  assert.equal(compareAnswer('has', 'was'), 'wrong');
  assert.equal(compareAnswer('I have been wating here sinse nine', 'I have been waiting here since nine'), 'close');
  assert.equal(compareAnswer('1991', '1990'), 'wrong');
  assert.equal(compareAnswer('', 'am'), 'wrong');
});

test('alternatives with " / " and several answers', () => {
  assert.equal(grade(["don't / do not"], 'do not'), 'correct');
  assert.equal(grade(['big / large'], 'Large'), 'correct');
  assert.equal(grade(['big', 'huge'], 'huge'), 'correct');
  assert.equal(grade(['big / large'], 'small'), 'wrong');
});

test('several gaps: one value per gap, in order', () => {
  const item = { prompt: '___ you ___?', answers: ['Are | ready / set'] };
  assert.equal(gapCount(item), 2);
  assert.deepEqual(gradeItem(item, ['are', 'set']), { status: 'correct', gaps: ['correct', 'correct'] });
  assert.deepEqual(gradeItem(item, ['ready', 'are']).gaps, ['wrong', 'wrong']);
  assert.deepEqual(gradeItem(item, ['are', '']), { status: 'wrong', gaps: ['correct', 'wrong'] });
  assert.equal(gradeItem(item, 'Are | ready').status, 'correct');
});

test('choice, match and true/false are never "close"', () => {
  const options = ['because', 'becauze', 'he / she'];
  assert.equal(grade(['because'], 'becauze', { kind: 'choice' }, { options }), 'wrong');
  assert.equal(grade(['he / she'], 'he / she', { kind: 'choice' }, { options }), 'correct');
  assert.equal(grade(['he / she'], 'he', { kind: 'choice' }, { options }), 'wrong');
  assert.equal(grade(['start talking'], 'start talking', { kind: 'match' }), 'correct');
  assert.equal(grade(['T'], 'T', { kind: 'truefalse' }), 'correct');
  assert.equal(grade(['T'], 'false', { kind: 'truefalse' }), 'wrong');
});

test('order', () => {
  assert.equal(grade(['Where are you from?'], 'Where are you from', { kind: 'order' }), 'correct');
  assert.equal(grade(['Where are you from?'], 'Where you are from', { kind: 'order' }), 'wrong');
});

test('transform: correct, close or pending — never wrong', () => {
  const key = ['I was wondering if you could help me.'];
  const opts = { kind: 'transform' };
  assert.equal(grade(key, 'i was wondering if you could help me', opts), 'correct');
  assert.equal(grade(key, 'I was wondering if you can help me', opts), 'close');
  assert.equal(grade(key, 'Help!', opts), 'pending');
  assert.equal(grade(key, '', opts), 'pending');
});

test('teacher-graded, open and keyless items stay pending', () => {
  assert.equal(grade(['x'], 'x', { grading: 'teacher' }), 'pending');
  assert.equal(grade(['x'], 'anything', { kind: 'open' }), 'pending');
  assert.equal(grade([], 'anything'), 'pending');
});

test('gradeExercise and tally', () => {
  const ex = { kind: 'gap', items: [{ n: 1, prompt: '___', answers: ['am'] }, { n: 2, prompt: '___', answers: ['is'] }] };
  assert.deepEqual(gradeExercise(ex, { 1: 'am' }), { 1: { status: 'correct' } });
  const all = gradeExercise(ex, { 1: 'am' }, { includeMissing: true });
  assert.equal(all[2].status, 'wrong');
  assert.deepEqual(tally(Object.values(all)), { correct: 1, close: 0, wrong: 1, pending: 0, total: 2 });
});

test('multiple-choice cloze and lettered options', () => {
  const options = ['A order', 'B request', 'C demand', 'D command'];
  assert.equal(grade(['A order'], 'A order', { kind: 'cloze' }, { options }), 'correct');
  assert.equal(grade(['A order'], 'B request', { kind: 'cloze' }, { options }), 'wrong');
  assert.equal(grade(['B known'], 'B knows', { kind: 'cloze' }, { options: ['B knows', 'B known'] }), 'wrong', 'never "close"');
  assert.equal(grade(['C demand'], 'C demand', { kind: 'choice' }, { options }), 'correct');
});

test('repeating the words around the gap is "close", with a hint', () => {
  const check = (prompt, answers, value) => gradeItem({ prompt, answers }, value, { kind: 'gap' });
  const hint = { status: 'close', note: 'Write only the missing words' };
  const future = "By 2030, I ___ (finish) paying the loan.";
  assert.deepEqual(check(future, ["'ll have finished"], "I'll have finished"), hint);
  assert.deepEqual(check(future, ["'ll have finished"], 'by 2030 I will have finished paying'), hint);
  assert.deepEqual(check('I ___ Sofía.', ['am'], "I'm"), hint);
  assert.deepEqual(check('She ___ a teacher.', ['is'], 'is a teacher'), hint);
  assert.equal(check('I ___ Sofía.', ['am'], 'am').status, 'correct');
  assert.equal(check('I ___ Sofía.', ['am'], 'I is').status, 'wrong');
  assert.equal(check('I ___ Sofía.', ['am'], 'you am').status, 'wrong');
  assert.equal(check('I ___ Sofía.', ['am'], 'I').status, 'wrong');
  assert.deepEqual(check('A ___ B ___ C', ['one | two'], ['A one', 'two']), { ...hint, gaps: ['close', 'correct'] });
});

test('numbers, ordinals, prices, times and bare contractions', () => {
  const same = (key, values, status = 'correct') => values.forEach((v) => assert.equal(grade([].concat(key), v), status, `${v} ↔ ${key}`));
  same('32', ['thirty-two', 'thirty two']);
  same('thirty-two', ['32']);
  same('fifth', ['5th']);
  same('21st', ['twenty-first']);
  same('1250', ['one thousand two hundred and fifty', '1,250', 'twelve hundred fifty']);
  same('105', ['a hundred and five']);
  same('32', ['thirty-three', '23'], 'wrong');
  same(['$9.50', 'nine fifty'], ['9.50', '$9.5', '9,50', 'nine dollars and fifty cents', '9 dollars 50', 'nine fifty']);
  same(['$9.50', 'nine fifty'], ['950', '£9.50', '9.05', 'nine five'], 'wrong');
  same("'ll", ['will', '’ll']);
  same("'ll be", ['will be']);
  same("'re going", ['are going']);
  same("'s", ['is', 'has']);
  same("'d", ['would', 'had']);
  same('7:30', ['seven thirty', 'half past seven', '7.30']);
  same('quarter to eight', ['7:45', 'a quarter to eight']);
  same('7:30', ['half past eight', '7:03'], 'wrong');
  same('7:30 a.m.', ['7:30 p.m.'], 'wrong');
  const write = (prompt, key, value) => gradeItem({ prompt, answers: [key] }, value).status;
  assert.equal(write('3 → ___', 'three', '3'), 'wrong', 'copying the figure is not writing the word');
  assert.equal(write('7:30 → ___', 'half past seven', '7:30'), 'wrong');
  assert.equal(write('I am 3___.', 'rd', 'rd'), 'correct');
});
