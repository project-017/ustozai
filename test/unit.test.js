import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer, findGaps, gradeOf, nextGapState, norm } from '../lib/grading.js';
import { cleanQuestion, parseQuestions } from '../lib/parse.js';
import { tkAt, tkDate, tkTime } from '../lib/time.js';

test('javob taqqoslash', () => {
  const ok = (answer, given) => checkAnswer({ answer }, given);
  assert.equal(ok('12500', '12 500'), 1);
  assert.equal(ok('0,5 | 1/2', '0.5'), 1);
  assert.equal(ok('0,5 | 1/2', ' 1/2 '), 1);
  assert.equal(ok("O'zbekiston", 'oʻzbekiston.'), 1);
  assert.equal(ok('5', '6'), 0);
  assert.equal(ok('', ''), 0);
  assert.equal(norm('6 × 7'), '6 * 7');
});
test('baho va takrorlash bosqichlari', () => {
  assert.deepEqual([100, 86, 85, 71, 70, 56, 55, 0].map(gradeOf), [5, 5, 4, 4, 3, 3, 2, 2]);
  assert.deepEqual(nextGapState(0, 90), { level: 1, days: 1, closed: false });
  assert.deepEqual(nextGapState(2, 80), { level: 3, days: 7, closed: true });
  assert.deepEqual(nextGapState(2, 60), { level: 0, days: 1, closed: false });
  assert.deepEqual(findGaps([{ skill: 'a', score: 1 }, { skill: 'b', score: 0 }, { skill: '', score: .5 }], 'M'), ['b', 'M']);
});
test('matndan savollar', () => {
  const r = parseQuestions("1. 25 × 4 = ?\nA) 90\nB) 100\nJavob: B\nIzoh: 25 ni 4 marta\n\n2) Poytaxt?\nJavob: Toshkent\n3. Insho yozing\nqish haqida\n4. Tanlang\n*A) bir\nB) ikki");
  assert.equal(r.length, 4);
  assert.deepEqual([r[0].type, r[0].answer, r[0].explanation], ['choice', '100', '25 ni 4 marta']);
  assert.deepEqual([r[1].type, r[1].answer], ['short', 'Toshkent']);
  assert.deepEqual([r[2].type, r[2].text], ['open', 'Insho yozing\nqish haqida']);
  assert.equal(r[3].answer, 'bir');
  assert.ok(cleanQuestion({ type: 'choice', text: 'x', options: ['a', 'b'], answer: 'c' }).error);
});
test('Toshkent vaqti', () => {
  const d = tkAt('2026-12-28', '02:00');
  assert.equal(d.toISOString(), '2026-12-27T21:00:00.000Z');
  assert.equal(tkDate(d), '2026-12-28'); assert.equal(tkTime(d), '02:00');
});
