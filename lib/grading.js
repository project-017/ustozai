export const gradeOf = (pct) => (pct >= 86 ? 5 : pct >= 71 ? 4 : pct >= 56 ? 3 : 2);

export function norm(s) {
  return String(s ?? '').toLowerCase()
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/[×·]/g, '*').replace(/[÷:]/g, '/')
    .replace(/(\d)\s+(?=\d{3}(\D|$))/g, '$1') // 12 500 -> 12500
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim().replace(/[.!?;]+$/, '').trim();
}

// To'g'ri javob bir nechta ko'rinishda berilishi mumkin: "yarim | 1/2"
export function checkAnswer(q, given) {
  const g = norm(given);
  if (!g) return 0;
  return String(q.answer).split('|').some((a) => norm(a) !== '' && norm(a) === g) ? 1 : 0;
}

export const isAuto = (q) => q.type !== 'open';

export function pctOf(scores) {
  return scores.length ? Math.round((100 * scores.reduce((a, b) => a + b, 0)) / scores.length) : 0;
}

// Javoblarni ko'nikma bo'yicha guruhlab, 70% dan pastlarini "bo'shliq" deb oladi.
export function findGaps(items, topic) {
  const by = new Map();
  for (const { skill, score } of items) {
    const k = (skill || topic).trim();
    by.set(k, [...(by.get(k) || []), score]);
  }
  return [...by].filter(([, s]) => pctOf(s) < 70).map(([k]) => k);
}

const STEPS = [1, 3, 7]; // kun
export function nextGapState(level, pct) {
  if (pct < 80) return { level: 0, days: 1, closed: false };
  const l = level + 1;
  return { level: l, days: STEPS[Math.min(l - 1, 2)], closed: l >= 3 };
}
