import { norm } from './grading.js';

/* Oddiy matndan savollar:
   1. 25 × 4 = ?
   A) 90
   B) 100
   Javob: B
   Variantsiz + "Javob: ..." -> qisqa javob; "Javob" yo'q -> yozma ish. To'g'ri variantni * bilan ham belgilash mumkin. */
export function parseQuestions(text) {
  const out = [];
  let q = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim().replace(/\*\*/g, '');
    if (!line) continue;
    let m;
    if ((m = line.match(/^(?:savol\s*)?\d{1,3}\s*[.)]\s+(.+)$/i))) {
      q = { text: m[1], opts: [], ans: '', explanation: '', skill: '' };
      out.push(q);
    } else if (!q) continue;
    else if ((m = line.match(/^(\*?)\s*([A-Da-d])\s*[).]\s*(.+)$/))) {
      const star = m[1] || /\*$/.test(m[3]);
      q.opts.push(m[3].replace(/\*$/, '').trim());
      if (star) q.ans = m[2].toUpperCase();
    } else if ((m = line.match(/^(?:to'?g'?ri )?javobi?\s*[:\-–]\s*(.+)$/i))) q.ans = m[1].trim();
    else if ((m = line.match(/^(?:izoh|tushuntirish)\s*[:\-–]\s*(.+)$/i))) q.explanation = m[1];
    else if ((m = line.match(/^(?:mavzu|ko'nikma)\s*[:\-–]\s*(.+)$/i))) q.skill = m[1];
    else if (q.opts.length) q.opts[q.opts.length - 1] += ' ' + line;
    else q.text += '\n' + line;
  }
  return out.map((q) => {
    let answer = q.ans;
    const letter = answer.match(/^([A-Da-d])(?:[).\s].*)?$/);
    if (q.opts.length && letter) answer = q.opts[letter[1].toUpperCase().charCodeAt(0) - 65] ?? '';
    return {
      type: q.opts.length >= 2 ? 'choice' : answer ? 'short' : 'open',
      text: q.text, options: q.opts.length >= 2 ? q.opts : [], answer,
      explanation: q.explanation, skill: q.skill,
    };
  });
}

const cut = (s, n) => String(s ?? '').trim().slice(0, n);

// Savolni tekshiradi; xato bo'lsa, o'zbekcha matn qaytaradi.
export function cleanQuestion(q) {
  const c = {
    type: ['choice', 'short', 'open'].includes(q?.type) ? q.type : 'open',
    text: cut(q?.text, 2000), answer: cut(q?.answer, 1000),
    options: Array.isArray(q?.options) ? q.options.map((o) => cut(o, 300)).filter(Boolean).slice(0, 6) : [],
    explanation: cut(q?.explanation, 1000), skill: cut(q?.skill, 100),
  };
  if (!c.text) return { error: 'savol matni bo\'sh' };
  if (c.type === 'choice') {
    if (c.options.length < 2) return { error: 'kamida 2 ta variant kerak' };
    const hit = c.options.find((o) => norm(o) === norm(c.answer));
    if (!hit) return { error: "to'g'ri variant belgilanmagan" };
    c.answer = hit;
  } else {
    c.options = [];
    if (c.type === 'short' && !c.answer) return { error: "to'g'ri javob yozilmagan" };
  }
  return { q: c };
}
