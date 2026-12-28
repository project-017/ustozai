// Aql charxlovchi mini o'yinlar. Har biri run(ctx) ko'rinishida: ctx.el ga chizadi, tugagach ctx.end(ball) chaqiradi.
import { html, $, $$, tgApp } from './ui.js';

const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (l) => l[rnd(0, l.length - 1)];
export const shuffle = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// --- Tez hisob
export function sum(level) {
  const a = rnd(2, 9), b = rnd(2, 9), t = rnd(0, 2);
  if (level < 2) {
    if (t === 0) { const x = rnd(11, 60), y = rnd(5, 39); return [`${x} + ${y}`, x + y]; }
    if (t === 1) { const x = rnd(30, 99), y = rnd(5, 29); return [`${x} − ${y}`, x - y]; }
    return [`${a} × ${b}`, a * b];
  }
  if (level < 4) {
    if (t === 0) return [`${a * b} : ${a}`, b];
    if (t === 1) { const x = rnd(12, 49); return [`${x} × ${a}`, x * a]; }
    const x = rnd(120, 480), y = rnd(25, 99); return [`${x} + ${y}`, x + y];
  }
  if (t === 0) { const x = rnd(3, 12), y = rnd(3, 12); return [`(${x} + ${y}) × ${a}`, (x + y) * a]; }
  if (t === 1) { const x = rnd(5, 40); return [`${x} + ${a} × ${b}`, x + a * b]; }
  const x = rnd(12, 30); return [`${x * a} : ${a}`, x];
}
export function near(right) {
  const s = new Set([right]);
  while (s.size < 4) { const v = right + pick([-10, -3, -2, -1, 1, 2, 3, 10, a10(right)]); if (v >= 0) s.add(v); }
  return shuffle([...s]);
}
const a10 = (n) => (n > 40 ? pick([-20, 20]) : pick([4, 5]));

function choose(ctx, text, options, right, next, why = '') {
  ctx.el.innerHTML = html`<p class="ask">${text}</p><div class="picks">${options.map((o) => html`<button>${o}</button>`)}</div><p class="soft why"></p>`;
  const bs = $$('button', ctx.el);
  bs.forEach((b, i) => { b.onclick = () => {
    const ok = options[i] === right;
    bs.forEach((x, j) => { x.disabled = true; if (options[j] === right) x.classList.add('ok'); });
    if (!ok) b.classList.add('no');
    ctx.buzz(ok);
    if (why) $('.why', ctx.el).textContent = why;
    ctx.later(() => next(ok), why ? 1700 : ok ? 220 : 1000);
  }; });
}

function tez(ctx) {
  let score = 0; const stop = Date.now() + 60_000;
  const tick = () => { const left = Math.ceil((stop - Date.now()) / 1000); if (left <= 0) return ctx.end(score); ctx.hud(`${left} soniya, ${score} ta to'g'ri`); return ctx.later(tick, 250); };
  const ask = () => { const [t, r] = sum(Math.floor(score / 5)); choose(ctx, `${t} = ?`, near(r), r, (ok) => { if (ok) score++; ask(); }); };
  tick(); ask();
}

// --- Juftini top
function juft(ctx) {
  const pairs = new Map();
  while (pairs.size < 6) { const a = rnd(2, 9), b = rnd(3, 9); if (![...pairs.keys()].includes(a * b)) pairs.set(a * b, `${a} × ${b}`); }
  const cards = shuffle([...pairs].flatMap(([r, t]) => [[r, t], [r, String(r)]]));
  let open = [], moves = 0, found = 0;
  const hud = () => ctx.hud(`${moves} urinish, ${found}/6 juft`);
  ctx.el.innerHTML = html`<div class="cards">${cards.map((_, i) => html`<button aria-label="${i + 1}-karta, yopiq"></button>`)}</div>`;
  const bs = $$('button', ctx.el); hud();
  const face = (i, on) => { bs[i].textContent = on ? cards[i][1] : ''; bs[i].classList.toggle('open', on); bs[i].setAttribute('aria-label', on ? cards[i][1] : `${i + 1}-karta, yopiq`); };
  bs.forEach((b, i) => { b.onclick = () => {
    if (open.length === 2 || open.includes(i) || b.classList.contains('ok')) return;
    face(i, true); open.push(i);
    if (open.length < 2) return;
    moves++; const [x, y] = open, ok = cards[x][0] === cards[y][0];
    if (ok) { [x, y].forEach((k) => bs[k].classList.add('ok')); open = []; found++; ctx.buzz(true); } else ctx.later(() => { face(x, false); face(y, false); open = []; }, 900);
    hud();
    if (found === 6) ctx.later(() => ctx.end(Math.max(10, 100 - Math.max(0, moves - 8) * 5)), 700);
  }; });
}

// --- Qatorni davom ettir
export function series(n) {
  const kinds = [
    () => { const s = rnd(1, 20), d = rnd(2, 9); return [[0, 1, 2, 3, 4].map((i) => s + d * i), `Har safar ${d} qo'shiladi.`]; },
    () => { const d = rnd(2, 9), s = d * 5 + rnd(1, 30); return [[0, 1, 2, 3, 4].map((i) => s - d * i), `Har safar ${d} ayiriladi.`]; },
    () => { const s = rnd(1, 6); return [[1, 2, 4, 8, 16].map((k) => s * k), 'Har safar 2 ga ko\'paytiriladi.']; },
    () => { const s = rnd(1, 15), a = rnd(2, 6), b = a + rnd(1, 5); return [[s, s + a, s + a + b, s + 2 * a + b, s + 2 * a + 2 * b], `Navbat bilan ${a} va ${b} qo'shiladi.`]; },
    () => { const s = rnd(1, 12), a = rnd(1, 3); const l = [s]; for (let i = 0; i < 4; i++) l.push(l[i] + a + i); return [l, 'Qo\'shiladigan son har safar 1 ga oshadi.']; },
    () => { const s = rnd(1, 4); return [[1, 3, 9, 27, 81].map((k) => s * k), 'Har safar 3 ga ko\'paytiriladi.']; },
  ];
  return kinds[n < 3 ? rnd(0, 1) : n < 6 ? rnd(2, 3) : rnd(3, 5)]();
}
function qator(ctx) {
  let n = 0, score = 0;
  const ask = () => {
    if (n === 10) return ctx.end(score);
    ctx.hud(`${n + 1}/10-savol, ${score} ta to'g'ri`);
    const [l, why] = series(n);
    return choose(ctx, `${l.slice(0, 4).join(',  ')},  ?`, near(l[4]), l[4], (ok) => { n++; if (ok) score++; ask(); }, why);
  };
  ask();
}

// --- So'z yig': harflar nuqta bilan ajratilgan (sh, ch, o', g' bitta harf)
export const WORDS = [
  ['k.i.t.o.b', "Uni o'qiymiz"], ['m.a.k.t.a.b', 'Bilim olinadigan joy'], ['d.a.f.t.a.r', 'Unga dars yozamiz'], ['q.a.l.a.m', 'Yozish va chizish quroli'],
  ['q.u.y.o.sh', "Kunduzi osmonda porlaydi"], ['y.u.l.d.u.z', 'Kechasi osmonda miltillaydi'], ['d.a.r.y.o', 'Katta oqar suv'], ['b.a.h.o.r', "Gullar ochiladigan fasl"],
  ['g.i.l.o.s', 'Mayda, qizil, shirin meva'], ['t.a.r.v.u.z', "Po'sti yashil, ichi qizil poliz ekini"], ['s.a.b.z.i', "To'q sariq ildizmeva"], ['q.u.y.o.n', 'Uzun quloqli hayvon'],
  ['t.u.l.k.i', 'Ertaklarda ayyor hayvon'], ['k.a.p.a.l.a.k', 'Rang-barang qanotli hasharot'], ['b.o.y.q.u.sh', 'Kechasi uchadigan qush'], ['sh.i.f.o.k.o.r', 'Kasallarni davolaydi'],
  ["o'.q.i.t.u.v.ch.i", 'Maktabda dars beradi'], ['s.o.a.t', "Vaqtni ko'rsatadi"], ['ch.u.m.o.l.i', 'Mehnatkash mayda hasharot'], ['b.o.d.r.i.n.g', "Salatga to'g'raladigan yashil sabzavot"],
  ['q.o.r.b.o.b.o', "Yangi yilda sovg'a ulashadi"], ['a.r.ch.a', 'Yangi yilda bezatiladigan daraxt'], ['p.o.y.e.z.d', 'Relsda yuradi'], ['s.a.m.o.l.y.o.t', 'Osmonda uchadigan transport'],
  ['t.o.sh.k.e.n.t', "O'zbekiston poytaxti"], ["k.o'.p.r.i.k", "Daryo ustidan o'tkazilgan yo'l"], ['m.u.z.q.a.y.m.o.q', 'Sovuq shirinlik'], ['ch.o.y.n.a.k', 'Unda choy damlanadi'],
].map(([w, hint]) => [w.split('.'), hint]);
function soz(ctx) {
  const list = shuffle(WORDS).slice(0, 8); let n = 0, score = 0;
  const ask = () => {
    if (n === list.length) return ctx.end(score);
    ctx.hud(`${n + 1}/8-so'z, ${score} ta topildi`);
    const [word, hint] = list[n]; let mix; do mix = shuffle(word); while (mix.join() === word.join());
    let used = [];
    ctx.el.innerHTML = html`<p class="ask small">${hint}</p><div class="slots" aria-live="polite">${word.map(() => html`<i></i>`)}</div><div class="tiles">${mix.map((c) => html`<button>${c}</button>`)}</div>
      <div class="btns"><button class="btn alt" id="undo">Orqaga</button><button class="btn alt" id="skip">Javobni ko'rish</button></div>`;
    const slots = $$('.slots i', ctx.el), bs = $$('.tiles button', ctx.el), box = $('.slots', ctx.el);
    const draw = () => { slots.forEach((x, i) => { x.textContent = used[i] === undefined ? '' : mix[used[i]]; }); bs.forEach((b, i) => { b.disabled = used.includes(i); }); };
    const finish = (ok) => { $$('button', ctx.el).forEach((b) => { b.disabled = true; }); box.classList.add(ok ? 'ok' : 'show'); n++; ctx.later(ask, ok ? 800 : 1800); };
    bs.forEach((b, i) => { b.onclick = () => {
      box.classList.remove('no'); used.push(i); draw();
      if (used.length < word.length) return;
      const ok = used.map((k) => mix[k]).join() === word.join(); ctx.buzz(ok);
      if (ok) { score++; finish(true); } else { box.classList.add('no'); bs.forEach((x) => { x.disabled = true; }); ctx.later(() => { used = []; box.classList.remove('no'); draw(); }, 800); }
    }; });
    $('#undo', ctx.el).onclick = () => { used.pop(); draw(); };
    $('#skip', ctx.el).onclick = () => { slots.forEach((x, i) => { x.textContent = word[i]; }); finish(false); };
    return draw();
  };
  ask();
}

// --- Mini sudoku 4×4
const clash = (g, i, v) => g.some((x, j) => j !== i && x === v && (j % 4 === i % 4 || (j >> 2) === (i >> 2) || ((j % 4) >> 1 === (i % 4) >> 1 && j >> 3 === i >> 3)));
const count = (g, lim = 2) => { const i = g.indexOf(0); if (i < 0) return 1; let n = 0; for (let v = 1; v <= 4 && n < lim; v++) if (!clash(g, i, v)) { const h = [...g]; h[i] = v; n += count(h, lim - n); } return n; };
export function sudokuGrid() {
  const fill = (g) => { const i = g.indexOf(0); if (i < 0) return g; for (const v of shuffle([1, 2, 3, 4])) if (!clash(g, i, v)) { const h = [...g]; h[i] = v; const r = fill(h); if (r) return r; } return null; };
  const g = fill(Array(16).fill(0));
  for (const i of shuffle([...g.keys()])) { if (g.filter(Boolean).length <= 6) break; const v = g[i]; g[i] = 0; if (count(g) !== 1) g[i] = v; }
  return g;
}
function sudoku(ctx) {
  const start = sudokuGrid(), g = [...start], began = Date.now(); let cur = g.indexOf(0), over = false;
  const secs = () => Math.floor((Date.now() - began) / 1000);
  const tick = () => { if (over) return; ctx.hud(`${secs()} soniya`); ctx.later(tick, 500); };
  ctx.el.innerHTML = html`<div class="sudoku">${g.map((v, i) => html`<button ${start[i] && 'disabled'}></button>`)}</div><div class="keys">${[1, 2, 3, 4].map((v) => html`<button>${v}</button>`)}<button aria-label="Katakni o'chirish">×</button></div>`;
  const cells = $$('.sudoku button', ctx.el), keys = $$('.keys button', ctx.el);
  const draw = () => cells.forEach((c, i) => { c.textContent = g[i] || ''; c.className = `${i === cur ? 'cur' : ''} ${g[i] && !start[i] && clash(g, i, g[i]) ? 'no' : ''}`; c.setAttribute('aria-label', `${(i >> 2) + 1}-qator, ${(i % 4) + 1}-ustun: ${g[i] || "bo'sh"}`); });
  cells.forEach((c, i) => { c.onclick = () => { cur = i; draw(); }; });
  keys.forEach((k, v) => { k.onclick = () => {
    if (over) return;
    g[cur] = v === 4 ? 0 : v + 1; draw();
    if (g.every((x, i) => x && !clash(g, i, x))) { over = true; ctx.buzz(true); cells.forEach((c) => c.classList.add('ok')); ctx.later(() => ctx.end(Math.max(10, 120 - Math.floor(secs() / 3))), 900); }
  }; });
  draw(); tick();
}

// --- Chiroqlar: yongan derazalar tartibini takrorlash
function chiroq(ctx) {
  const seq = []; let at = 0, mine = false;
  ctx.el.innerHTML = html`<div class="wins">${[...Array(9)].map((_, i) => html`<button aria-label="${i + 1}-deraza"></button>`)}</div>`;
  const bs = $$('button', ctx.el);
  const lamp = (i, ms) => { bs[i].classList.add('on'); ctx.later(() => bs[i].classList.remove('on'), ms); };
  const round = () => {
    mine = false; at = 0; let n; do n = rnd(0, 8); while (n === seq.at(-1)); seq.push(n);
    ctx.hud(`${seq.length}-bosqich: qarab turing`);
    const step = Math.max(380, 720 - seq.length * 30);
    seq.forEach((k, i) => ctx.later(() => lamp(k, step * .65), 600 + i * step));
    ctx.later(() => { mine = true; ctx.hud(`${seq.length}-bosqich: endi siz`); }, 600 + seq.length * step);
  };
  bs.forEach((b, i) => { b.onclick = () => {
    if (!mine) return;
    if (seq[at] !== i) { mine = false; ctx.buzz(false); b.classList.add('no'); bs[seq[at]].classList.add('on'); ctx.later(() => ctx.end(seq.length - 1), 1200); return; }
    lamp(i, 220); at++;
    if (at === seq.length) { ctx.buzz(true); mine = false; ctx.later(round, 500); }
  }; });
  round();
}

const dots = (n, on) => html`<span class="dots">${[...Array(n)].map((_, i) => html`<i class="${on.includes(i) && 'on'}"></i>`)}</span>`;
export const GAMES = {
  tez: { name: 'Tez hisob', about: '1 daqiqada nechta misol?', how: "To'g'ri javobni bosing. Misollar borgan sari qiyinlashadi.", unit: "ta to'g'ri javob", pic: '7×8', run: tez },
  chiroq: { name: 'Chiroqlar', about: 'Xotirani mashq qiladi', how: 'Derazalar qaysi tartibda yonganini eslab qoling va takrorlang.', unit: 'bosqichdan o\'tildi', pic: dots(9, [1, 3, 8]), run: chiroq },
  juft: { name: 'Juftini top', about: "Ko'paytirish jadvali", how: "Ikkita karta oching: misol va uning javobi juft bo'ladi.", unit: 'ball (eng ko\'pi 100)', pic: '42 ?', run: juft },
  qator: { name: 'Qatorni davom ettir', about: 'Mantiqiy fikrlash', how: 'Sonlar qanday qoida bilan ketayotganini toping.', unit: "ta to'g'ri, 10 tadan", pic: '2 4 8', run: qator },
  soz: { name: "So'z yig'", about: 'Harflardan so\'z tuzish', how: "Izohni o'qing va harflarni to'g'ri tartibda bosing.", unit: "ta so'z, 8 tadan", pic: "O' Q I", run: soz },
  sudoku: { name: 'Mini sudoku', about: 'Diqqat va mantiq', how: "Har bir qator, ustun va 2×2 bo'lakda 1, 2, 3, 4 bir martadan bo'lsin. Tezroq yechsangiz, ball ko'proq.", unit: 'ball', pic: dots(4, [0, 3]), run: sudoku },
};

export function playGame(id, root, end) {
  const el = $('#game', root); let over = false;
  // Sahifadan chiqib ketilsa, barcha taymerlar o'zi to'xtaydi
  const alive = () => !over && el.isConnected;
  GAMES[id].run({
    el, hud: (t) => { if (alive()) $('#hud').textContent = t; },
    later: (f, ms) => setTimeout(() => { if (alive()) f(); }, ms),
    buzz: (ok) => tgApp?.HapticFeedback?.[ok ? 'impactOccurred' : 'notificationOccurred']?.(ok ? 'light' : 'error'),
    end: (score) => { if (alive()) { over = true; end(score); } },
  });
}
