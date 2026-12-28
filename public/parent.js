import { html, api, $, $$, toast, shrink, day, hm, isoDate, mark, meter, empty, ask, tgApp } from './ui.js';
import { GAMES, playGame } from './games.js';
import { drawCert, certJpg } from './cert.js';

const star = html`<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z"/></svg>`;
const arrow = html`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
const steps = (n) => html`<span class="steps" role="img" aria-label="3 bosqichdan ${n} tasi o'tildi">${[1, 2, 3].map((i) => html`<i class="${i <= n && 'on'}"></i>`)}</span>`;

// 30 ta deraza = 30 kun. Qo'shilgan kundan boshlanadi, 30 kundan oshsa oxirgi 30 kun ko'rinadi.
function house(since, days, fresh) {
  const DAY = 864e5, today = isoDate(), gone = Math.round((new Date(today) - new Date(since)) / DAY);
  const start = +new Date(since) + Math.max(0, gone - 29) * DAY, lit = new Set(days);
  const wins = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(start + i * DAY).toISOString().slice(0, 10), on = lit.has(d);
    return html`<rect class="win ${on && 'on'} ${d === today && 'now'} ${on && d === today && fresh && 'new'}" x="${39 + (i % 10) * 30}" y="${84 + Math.floor(i / 10) * 32}" width="18" height="21" rx="3"/>`;
  });
  return html`<svg class="house" viewBox="0 0 375 196" role="img" aria-label="Uyda 30 ta deraza bor, ${days.length} tasi yongan">
    ${[[18, 30, 2], [52, 12, 2.6], [96, 38, 2], [150, 10, 2.2], [206, 34, 2.6], [262, 14, 2], [352, 44, 2.6], [14, 96, 2], [362, 110, 2]].map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".8"/>`)}
    <path d="M22 72H353V190H22Z" fill="#3d57a6"/><path d="M58 40h22v26H58z" fill="#33498f"/>
    <path d="M14 74Q12 60 30 60H345Q363 60 361 74Q352 84 340 76Q322 88 304 77Q280 86 262 76Q240 88 218 77Q196 85 176 76Q152 88 132 77Q110 86 92 76Q70 88 52 77Q34 88 14 74Z" fill="#fff"/><path d="M54 42q0-8 15-8t15 8z" fill="#fff"/>
    <image href="/owl.svg" x="286" y="2" width="56" height="64"/>${wins}
    <path d="M0 184Q60 170 130 180T260 178T375 182V197H0Z" fill="var(--bg)"/></svg>`;
}
const caption = (n) => (n ? `${n} ta deraza yondi. Har bir dars qilingan kun bitta derazani yoritadi.` : 'Birinchi topshiriqni bajaring, uyda birinchi chiroq yonadi.');

const certOf = (x) => ({ template: x.template, doc: x.doc, award: x.award, text: x.body, name: x.name, cls: x.class_name, school: x.school, signer: x.signer, date: x.day, place: x.place });

// Tanlangan farzand bo'limlar orasida saqlanadi
let kidId = 0;
// Bugun necha daqiqa o'ynalgani (faqat shu telefonda)
const played = () => { try { const [d, m] = localStorage.getItem('played').split('|'); return d === isoDate() ? Number(m) : 0; } catch { return 0; } };
const addPlayed = (m) => { try { localStorage.setItem('played', `${isoDate()}|${played() + m}`); } catch { /* xotira yopiq */ } };
const pickKid = (me, c) => { const k = me.children.find((x) => x.id === Number(c || kidId)) || me.children[0]; kidId = k?.id; return k; };
export const tabsFor = (me, root) => root !== 'register' && pickKid(me)?.status === 'active';
const chipsOf = (me, kid) => me.children.length > 1 && html`<div class="chips">${me.children.map((k) => html`<button class="chip" data-act="kid" data-id="${k.id}" aria-pressed="${k.id === kid.id}">${k.name}</button>`)}</div>`;
const mean = (l) => (l.length ? Math.round(l.reduce((a, x) => a + x.pct, 0) / l.length) : null);

// Bugun yoki kechadan orqaga uzluksiz dars qilingan kunlar
function streak(days) {
  const set = new Set(days), back = (n) => new Date(+new Date(isoDate()) - n * 864e5).toISOString().slice(0, 10);
  let i = set.has(back(0)) ? 0 : 1, n = 0;
  while (set.has(back(i))) { n++; i++; }
  return n;
}
function widgets(d) {
  const ago = (t) => (Date.now() - new Date(t)) / 864e5;
  const week = d.assignments.filter((a) => ago(a.published) < 7), done = d.assignments.filter((a) => a.status);
  const graded = done.filter((a) => a.pct !== null);
  const avg = mean(graded.filter((a) => ago(a.done_at) < 7)), prev = mean(graded.filter((a) => ago(a.done_at) >= 7 && ago(a.done_at) < 14));
  const n = week.filter((a) => a.status).length, diff = avg !== null && prev !== null ? avg - prev : null;
  const late = done.filter((a) => a.late).length, run = streak(d.days);
  return html`<div class="widgets">
    <div><b>${n}/${week.length}</b><span>ish topshirildi</span><div class="pips">${week.length <= 14 && week.map((_, i) => html`<i class="${i < n && 'on'}"></i>`)}</div></div>
    <div><b>${avg === null ? '–' : `${avg}%`}</b><span>o'rtacha natija</span><small>${avg === null ? 'baho chiqqach ko\'rinadi' : diff === null ? 'birinchi hafta' : diff === 0 ? "o'tgan hafta bilan bir xil" : `o'tgan haftadan ${Math.abs(diff)}% ${diff > 0 ? 'yuqori' : 'past'}`}</small></div>
    <div><b>${run} kun</b><span>uzluksiz dars</span><small>${run ? (d.days.includes(isoDate()) ? 'bugun ham bajarildi' : 'bugun ham davom ettiring') : 'bugun boshlasa bo\'ladi'}</small></div>
    <div><b>${done.length ? `${Math.round(100 * (done.length - late) / done.length)}%` : '–'}</b><span>o'z vaqtida</span><small>${!done.length ? "hali ish yo'q" : late ? `${late} ta ish kechikkan` : 'kechikish yo\'q'}</small></div></div>`;
}

export const parentViews = {
  register: (me, _, nav) => ({
    body: html`<header class="sheet welcome"><img src="/owl.svg" alt=""><div><h1>${me.children.length ? "Yana bir farzand qo'shish" : 'Salom, men Bilimdonman!'}</h1>
      <p class="soft">${me.class_name}. Bu yerda ota-ona farzandi bilan birga dars qiladi.</p></div></header>
      <form data-act="register">
        <label class="f">Farzandingizning ism-familiyasi<input name="name" maxlength="60" autocomplete="off" required minlength="3" placeholder="Masalan: Aliyev Sardor"></label>
        ${!me.consent && html`<h2>Rozilik</h2>
        <label class="check"><input type="checkbox" name="adult" required><span>Men 18 yoshdan kattaman va bu bolaning ota-onasi yoki vasiysiman.</span></label>
        <label class="check"><input type="checkbox" name="consent" required><span>Farzandimning ismi, javoblari va baholari saqlanishiga hamda ustozga ko'rinishiga roziman. Daftar rasmlari 14 kundan keyin o'chiriladi.</span></label>
        <label class="check"><input type="checkbox" name="ai_ok"><span>Yozma javob va rasmlarni sun'iy intellekt (Google Gemini) tekshirishiga roziman. Ism yuborilmaydi, lekin yuborilgan matn va rasmlarni Google xodimlari ko'rishi mumkin. Belgilamasangiz, ularni ustozning o'zi tekshiradi.</span></label>`}
        <button class="btn wide" style="margin-top:14px">Ustozga yuborish</button>
      </form>`,
    on: {
      async register(e, form) {
        const f = new FormData(form);
        await api('register', { name: f.get('name'), adult: !!f.get('adult'), consent: !!f.get('consent'), ai_ok: !!f.get('ai_ok') });
        await nav.reload();
      },
    },
  }),

  async home(me, { c }, nav) {
    const kid = pickKid(me, c), chips = chipsOf(me, kid);
    const on = {
      kid: (e, b) => nav.replace('home', { c: b.dataset.id }),
      results: () => nav.tab('results'),
      open: (e, b) => nav.go('task', { c: kid.id, a: b.dataset.id }),
      gap: (e, b) => nav.go('gap', { id: b.dataset.id }),
      refresh: () => nav.reload(),
    };
    if (kid.status !== 'active') {
      return { on, body: html`<header class="sheet welcome"><img src="/owl.svg" alt=""><div><h1>${kid.name}</h1><p class="soft">${me.class_name}</p></div></header>${chips}
        <div class="card"><h3>So'rov ustozga yuborildi</h3><p class="soft">Ustoz tasdiqlagach, Telegram'da xabar keladi va topshiriqlar shu yerda ochiladi.</p>
        <button class="btn alt wide" style="margin-top:12px" data-act="refresh">Yangilash</button></div>` };
    }
    const d = await api(`child/${kid.id}`);
    const todo = d.assignments.filter((a) => !a.status).reverse();
    const fresh = todo.filter((a) => new Date(a.due_at) > new Date()), late = todo.filter((a) => new Date(a.due_at) <= new Date());
    const due = d.gaps.filter((g) => !g.closed && g.due);
    const task = (a, isLate) => html`<button class="card task" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="q">${a.topic}</span>
      <span class="soft" style="display:block">${isLate ? "Muddati o'tgan, topshirsa bo'ladi" : `${day(a.due_at)} soat ${hm(a.due_at)} gacha`}, ${a.n} ta savol</span></span><span class="go">${arrow}</span></button>`;
    // Bugungi chiroq birinchi marta ko'rsatilganda yonadi
    const key = `lamp:${kid.id}`, today = isoDate(), seen = localStorage.getItem(key) === today;
    if (d.days.includes(today)) localStorage.setItem(key, today);
    return { on, body: html`<header class="sheet home"><div class="top"><div><h1>${kid.name}</h1><p class="soft">${me.class_name}</p></div><span class="stars" aria-label="${d.stars} yulduz">${star}${d.stars}</span></div>
        ${house(d.student.since, d.days, !seen)}</header><p class="sill">${caption(d.days.length)}</p>${chips}
      <h2>Bugungi vazifalar</h2>
      ${fresh.length ? fresh.map((a) => task(a)) : empty("Hozircha yangi topshiriq yo'q. Chiqqanda guruhda xabar beraman.")}
      ${due.length > 0 && html`<h2>Qayta shug'ullanamiz</h2>${due.map((g) => html`<button class="card task" data-act="gap" data-id="${g.id}"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}</span>${steps(g.level)}</span><span class="go">${arrow}</span></button>`)}`}
      ${late.length > 0 && html`<h2>Topshirilmay qolgan</h2>${late.map((a) => task(a, true))}`}
      <h2>Shu hafta</h2>${widgets(d)}<button class="btn alt wide" data-act="results">Batafsil natijalar</button>` };
  },

  async results(me, { c }, nav) {
    const kid = pickKid(me, c);
    const [d, cls, certs] = await Promise.all([api(`child/${kid.id}`), api(`child/${kid.id}/class`), api(`child/${kid.id}/certs`)]);
    const done = d.assignments.filter((a) => a.status), wait = d.gaps.filter((g) => !g.closed && !g.due), closed = d.gaps.filter((g) => g.closed);
    const last = done.filter((a) => a.pct !== null).sort((a, b) => new Date(a.done_at) - new Date(b.done_at)).slice(-12);
    const by = [...d.bySubject].sort((a, b) => b.pct - a.pct), top = by[0], low = by.at(-1);
    return {
      ready: () => certs.forEach((x) => drawCert($(`[data-cert="${x.id}"]`), certOf(x), 480).catch(() => {})),
      on: {
        kid: (e, b) => nav.replace('results', { c: b.dataset.id }),
        cert: (e, b) => nav.go('cert', { x: certs.find((y) => y.id === Number(b.dataset.id)) }),
        open: (e, b) => nav.go('task', { c: kid.id, a: b.dataset.id }),
        pick(e, b) {
          const x = last[b.dataset.i];
          $$('.plot button').forEach((y) => y.classList.toggle('on', y === b));
          $('.read').textContent = `${x.subject}, ${x.topic}: ${x.pct}%, baho ${x.grade}`;
        },
      },
      body: html`<header class="sheet"><h1>Natijalar</h1><p class="soft">${kid.name}</p></header>${chipsOf(me, kid)}
        ${certs.length > 0 && html`<h2 class="first">Sertifikatlar</h2><div class="certs">${certs.map((x) => html`<button data-act="cert" data-id="${x.id}"><canvas data-cert="${x.id}" width="480" height="339"></canvas><b>${x.doc}</b><span class="soft">${[x.place && `${x.place}-o'rin`, x.award].filter(Boolean).join(', ')}</span></button>`)}</div>`}
        <h2 class="${!certs.length && 'first'}">Shu hafta</h2>${widgets(d)}
        ${!last.length ? empty("Birinchi baho chiqqach, natijalar grafigi shu yerda paydo bo'ladi.") : html`
        <h2>Oxirgi ishlar</h2><div class="card"><div class="plot">${last.map((x, i) => html`<button data-act="pick" data-i="${i}" aria-label="${x.subject}: ${x.pct}%"><i style="height:${Math.max(2, x.pct)}%"></i></button>`)}</div>
          <p class="read" style="margin-top:8px">Ustunni bosing, qaysi ish ekani chiqadi.</p></div>
        <h2>Sinf bilan taqqoslash</h2><div class="card">${cls.class === null ? html`<p>Kamida 5 ta sinfdoshi ham shu ishlarni topshirgach, sinf o'rtachasi ko'rinadi.</p>` : html`${meter(kid.name, cls.mine)}${meter("Sinf o'rtachasi", cls.class)}<p class="soft" style="margin-top:12px">Faqat farzandingiz ham topshirgan ishlar hisoblangan.</p>`}</div>
        <h2>Fanlar bo'yicha</h2><div class="card">${top !== low && top.pct > low.pct && html`<p style="margin-bottom:14px">Eng kuchli fani: <b>${top.subject}</b>. Ko'proq mashq kerak: <b>${low.subject}</b>.</p>`}${d.bySubject.map((x) => meter(x.subject, x.pct, `${x.n} ta ish`))}</div>`}
      ${wait.length > 0 && html`<h2>Keyingi takrorlash</h2><div class="list">${wait.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}</span>${steps(g.level)}</span><span class="tag">${day(g.next_at)}</span></div>`)}</div>`}
      ${closed.length > 0 && html`<h2>O'zlashtirilgan mavzular</h2><div class="list">${closed.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}</span></span><span class="tag ok">o'zlashtirildi</span></div>`)}</div>`}
      ${done.length > 0 && html`<h2>Topshirilgan ishlar</h2><div class="list">${done.map((a) => html`<button class="row" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic}</span></span>
        ${a.status === 'done' ? mark(a.grade) : html`<span class="tag warn">tekshirilmoqda</span>`}</button>`)}</div>`}`,
    };
  },

  async cert(me, { x }) {
    const src = await certJpg(certOf(x));
    return { body: html`<header class="sheet"><h1>${x.doc}</h1><p class="soft">${[x.place && `${x.place}-o'rin`, x.award].filter(Boolean).join(', ')}</p></header>
      <img class="photo" src="${src}" alt="${x.name}: ${x.doc}"><p class="soft" style="margin-top:12px">Rasmni bosib tursangiz, telefonga saqlash mumkin. </p>` };
  },

  async games(me, { c }, nav) {
    const kid = pickKid(me, c), best = Object.fromEntries((await api(`child/${kid.id}/games`)).map((g) => [g.game, g]));
    return {
      on: { kid: (e, b) => nav.replace('games', { c: b.dataset.id }), play: (e, b) => nav.go('play', { g: b.dataset.g }) },
      body: html`<header class="sheet welcome"><img src="/owl.svg" alt=""><div><h1>Aqlni charxlaymiz</h1><p class="soft">${played() >= 20 ? "Bugun ancha o'ynadingiz. Ko'zlaringiz dam olsin, ertaga davom etamiz." : "Darsdan keyin 10 daqiqa o'yin miyaga foydali."}</p></div></header>${chipsOf(me, kid)}
        <div class="games">${Object.entries(GAMES).map(([k, g]) => html`<button data-act="play" data-g="${k}"><span class="pic pic-${k}" aria-hidden="true">${g.pic}</span><b>${g.name}</b><span class="soft">${g.about}</span>
          <span class="rec">${best[k]?.best ? `Rekord: ${best[k].best}` : 'Hali o\'ynalmagan'}${best[k]?.class > (best[k]?.best || 0) && html`<br>Sinf rekordi: ${best[k].class}`}</span></button>`)}</div>`,
    };
  },

  play(me, { g }, nav) {
    const kid = pickKid(me), game = GAMES[g], began = Date.now();
    return {
      body: html`<header class="sheet game-top"><h1>${game.name}</h1><p id="hud" role="status"></p></header><p class="soft">${game.how}</p><div id="game"></div>`,
      ready: (root) => playGame(g, root, async (score) => {
        addPlayed((Date.now() - began) / 6e4);
        tgApp?.HapticFeedback?.notificationOccurred?.('success');
        const r = await api(`child/${kid.id}/game`, { game: g, score }).catch(() => null);
        if (!$('#game')) return;
        nav.show({
          body: html`<header class="sheet welcome"><img src="/owl.svg" alt=""><div><h1>${r?.record ? 'Yangi rekord!' : score ? 'Yaxshi mashq bo\'ldi!' : 'Yana bir urinib ko\'ring'}</h1><p class="soft">${game.name}</p></div></header>
            <div class="card final"><b>${score}</b><span>${game.unit}</span></div><p class="soft" style="text-align:center">${r ? `Eng yaxshi natija: ${r.best}` : "Internet uzilgani uchun natija saqlanmadi."}</p>
            <button class="btn wide" style="margin-top:16px" data-act="again">Yana o'ynash</button><button class="btn alt wide" style="margin-top:10px" data-act="all">Boshqa o'yinlar</button>`,
          on: { again: () => nav.render(), all: () => nav.tab('games') },
        });
      }),
    };
  },

  async task(me, { c, a }, nav) {
    const d = await api(`child/${c}/a/${a}`);
    return d.submission ? result(d, c, nav) : solve(d, c, nav);
  },

  async gap(me, { id }, nav) {
    const p = await api(`gap/${id}`, {});
    return {
      body: html`<header class="sheet"><h1>${p.topic}</h1><p class="soft">${p.subject}. Qayta shug'ullanamiz.</p></header>
        ${p.explanation && html`<h2>Eslab olamiz</h2><div class="card q">${p.explanation}</div>`}
        ${p.by_ai && html`<p class="soft">Bu mashqni sun'iy intellekt tuzdi. Xato ko'rsangiz, ustozga ayting.</p>`}
        <h2>Mashqlar</h2><form data-act="send">${p.questions.map((q, i) => question(q, i, `q${i}`))}<button class="btn wide">Tekshirish</button></form>`,
      on: {
        async send(e, form) {
          const f = new FormData(form);
          const r = await api(`practice/${p.id}`, { answers: p.questions.map((_, i) => f.get(`q${i}`) || '') });
          nav.show({
            body: html`<header class="sheet"><h1>${r.passed ? 'Barakalla!' : 'Yana ozgina mashq kerak'}</h1><p class="soft">${p.topic}: ${r.pct}%</p></header>
              <div class="card">${r.closed ? "Bu mavzu to'liq o'zlashtirildi." : r.passed ? "Yaxshi natija. Esdan chiqmasligi uchun bu mavzu bir necha kundan keyin yana qaytadi." : 'Pastdagi izohlarni birga o\'qib chiqing. Ertaga shu mavzudan yangi mashq ochiladi.'}</div>
              ${r.questions.map((q, i) => answered(q, i))}<button class="btn wide" data-act="home">Bosh sahifa</button>`,
            on: { home: () => nav.home() },
          });
        },
      },
    };
  },
};

const question = (q, i, name) => html`<div class="card"><p class="soft">${i + 1}-savol</p><h3 class="q">${q.text}</h3>
  ${q.type === 'choice' && q.options.map((o) => html`<label class="opt"><input type="radio" name="${name}" value="${o}"><span>${o}</span></label>`)}
  ${q.type === 'short' && html`<input name="${name}" aria-label="Javob" placeholder="Javob" autocomplete="off" maxlength="300">`}
  ${q.type === 'open' && html`<textarea name="${name}" aria-label="Javob" placeholder="Javobni shu yerga yozing yoki daftarni rasmga oling" maxlength="4000"></textarea>
    <label class="btn alt small" style="margin-top:10px">Daftar rasmini qo'shish<input type="file" accept="image/*" data-change="photo" data-q="${q.id}" hidden></label><div data-photo="${q.id}"></div>`}</div>`;

function answered(q, i) {
  const s = q.score, cls = s === null || s === undefined ? 'warn' : s >= .7 ? 'ok' : 'no';
  return html`<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><span class="soft">${i + 1}-savol</span>
      <span class="tag ${cls}">${cls === 'warn' ? 'tekshirilmoqda' : q.type === 'open' ? `${Math.round(s * 100)}%` : s ? "to'g'ri" : 'xato'}</span></div>
    <h3 class="q">${q.text}</h3>
    ${q.type === 'choice' ? q.options.map((o) => html`<div class="opt ${o === q.answer ? 'ok' : o === q.given && 'no'}">${o}${o === q.given && html` <span class="soft">(javobingiz)</span>`}</div>`)
      : html`<div class="note ${cls}">${q.given ? html`Javobingiz: ${q.given}` : q.type === 'open' && cls !== 'no' ? 'Daftar rasmi yuborilgan' : 'Matnli javob yozilmagan'}</div>${(q.type === 'short' && !s) && html`<div class="note ok">To'g'ri javob: ${q.answer.split('|')[0].trim()}</div>`}`}
    ${q.comment && html`<div class="note"><b>${q.by_ai ? "Sun'iy intellekt izohi" : 'Ustoz izohi'}</b><br>${q.comment}</div>`}
    ${q.explanation && html`<div class="note">${q.explanation}</div>`}</div>`;
}

function result({ assignment: a, submission: s, questions }, c, nav) {
  // Yozma ish orqa fonda tekshiriladi: sahifa ochiq tursa, baho o'zi paydo bo'ladi
  const ready = s.status === 'ai' && ((root) => {
    const el = root.firstElementChild;
    let left = 15;
    const again = () => setTimeout(async () => {
      if (!el.isConnected) return;
      const d = await api(`child/${c}/a/${a.id}`).catch(() => null);
      if (!el.isConnected) return;
      if (d && d.submission.status !== 'ai') nav.show(result(d, c, nav)); else if (--left) again();
    }, 4000);
    again();
  });
  return { on: {}, ready: ready || undefined, body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1></header>
    <div class="card result">${s.status === 'done' ? html`${mark(s.grade, true)}<div><h3>${s.pct}% to'g'ri</h3><p class="soft">${s.grade >= 4 ? 'Barakalla, shunday davom eting!' : "Xatolarni birga ko'rib chiqing, keyin takrorlash mashqini bajaring."}${s.late ? ' Kechikib topshirilgan.' : ''}</p></div>`
      : html`<div><h3>Topshirildi</h3><p class="soft">${s.status === 'ai' ? "Yozma javoblar tekshirilmoqda, odatda bir daqiqagacha." : "Yozma javoblarni ustoz tekshiradi."} Baho chiqqanda Telegram'da xabar keladi.</p></div>`}</div>
    ${s.teacher_comment && html`<div class="card"><b>Ustoz izohi</b><p class="q">${s.teacher_comment}</p></div>`}
    ${questions.map(answered)}` };
}

function solve({ assignment: a, questions }, c, nav) {
  const key = `draft:${c}:${a.id}`, photos = {};
  const read = (form) => { const f = new FormData(form); return Object.fromEntries(questions.map((q) => [q.id, String(f.get(`q${q.id}`) || '')])); };
  return {
    body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1><p class="soft">Muddat: ${day(a.due_at)}, ${hm(a.due_at)}</p></header>
      ${a.note && html`<div class="card q">${a.note}</div>`}
      <form data-act="send" data-input="save">${questions.map((q, i) => question(q, i, `q${q.id}`))}<button class="btn wide">Topshirish</button>
      <p class="soft" style="margin-top:8px;text-align:center">Topshirgandan keyin javobni o'zgartirib bo'lmaydi.</p></form>`,
    ready(root) {
      let d; try { d = JSON.parse(localStorage.getItem(key) || '{}'); } catch { d = {}; }
      for (const q of questions) {
        if (!d[q.id]) continue;
        if (q.type === 'choice') $$(`[name=q${q.id}]`, root).forEach((r) => { r.checked = r.value === d[q.id]; });
        else $(`[name=q${q.id}]`, root).value = d[q.id];
      }
    },
    on: {
      save: (e, form) => { try { localStorage.setItem(key, JSON.stringify(read(form))); } catch { /* xotira yopiq */ } },
      async photo(e, input) {
        if (!input.files[0]) return;
        const id = input.dataset.q;
        if (!photos[id] && Object.keys(photos).length >= 6) throw new Error("Bitta ishga ko'pi bilan 6 ta rasm qo'shiladi");
        photos[id] = await shrink(input.files[0]);
        const img = new Image(); img.className = 'photo'; img.alt = 'Daftar rasmi'; img.src = photos[id];
        $(`[data-photo="${id}"]`).replaceChildren(img);
      },
      async send(e, form) {
        const v = read(form);
        const empty = questions.filter((q) => !v[q.id].trim() && !photos[q.id]).length;
        if (!(await ask(empty ? `${empty} ta savol javobsiz qoldi. Shunday topshirasizmi?` : 'Ishni topshirasizmi?'))) return;
        const btn = $('button.btn.wide', form); btn.textContent = 'Yuborilmoqda…';
        try {
          const r = await api(`child/${c}/a/${a.id}`, { answers: Object.fromEntries(questions.map((q) => [q.id, { text: v[q.id], photo: photos[q.id] }])) });
          localStorage.removeItem(key);
          nav.show(result(r, c, nav));
        } catch (x) {
          // Aloqa uzilib, ish aslida yetib borgan bo'lsa: xato o'rniga natijani ko'rsatamiz
          if (x.status !== 409) throw x;
          localStorage.removeItem(key); await nav.refresh();
        } finally { btn.textContent = 'Topshirish'; }
      },
    },
  };
}
