import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { body: { dataset: { app: 'parent' } } }; globalThis.window = globalThis;
const { sum, near, series, sudokuGrid, WORDS } = await import('../public/games.js');

test("misollar to'g'ri va variantlar takrorlanmaydi", () => {
  for (let i = 0; i < 3000; i++) {
    const [t, r] = sum(i % 6);
    assert.equal(Function(`return ${t.replaceAll('×', '*').replaceAll('−', '-').replaceAll(':', '/')}`)(), r, t);
    assert.ok(Number.isInteger(r) && r > 0);
    const o = near(r); assert.equal(new Set(o).size, 4); assert.ok(o.includes(r) && o.every((x) => x >= 0));
  }
});
test('qatorlar qoidaga mos', () => {
  for (let i = 0; i < 1000; i++) { const [l, why] = series(i % 10); assert.equal(l.length, 5); assert.ok(l.every((x) => Number.isInteger(x) && x > 0) && why); }
});
test('sudoku yechimi yagona', () => {
  const ok = (g, i, v) => !g.some((x, j) => x === v && (j % 4 === i % 4 || (j >> 2) === (i >> 2) || ((j % 4 >> 1) === (i % 4 >> 1) && (j >> 3) === (i >> 3))));
  const all = (g) => { const i = g.indexOf(0); if (i < 0) return 1; let n = 0; for (const v of [1, 2, 3, 4]) if (ok(g, i, v)) n += all(g.with(i, v)); return n; };
  for (let i = 0; i < 200; i++) { const g = sudokuGrid(); assert.equal(all(g), 1); assert.ok(g.filter(Boolean).length <= 9); }
});
test("so'zlar ro'yxati", () => { assert.equal(new Set(WORDS.map(([w]) => w.join(''))).size, WORDS.length); assert.ok(WORDS.every(([w, h]) => w.length >= 4 && h)); });
