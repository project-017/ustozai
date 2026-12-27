import { html, api, $, $$, toast, shrink, day, hm, mark, bar, ask } from './ui.js';

export const parentViews = {
  register: (me, _, nav) => ({
    body: html`<header class="sheet"><h1>${me.children.length ? "Yana bir farzand qo'shish" : 'Xush kelibsiz!'}</h1>
      <p class="soft">${me.class_name}. Ilovadan ota-ona farzandi bilan birga foydalanadi.</p></header>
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
    const kids = me.children;
    const kid = kids.find((k) => k.id === Number(c)) || kids[0];
    const chips = html`<div class="chips">${kids.length > 1 && kids.map((k) => html`<button class="chip" data-act="kid" data-id="${k.id}" aria-pressed="${k.id === kid.id}">${k.name}</button>`)}</div>`;
    const foot = html`<h2>Sozlamalar</h2><div class="card">
      ${me.ai && html`<label class="check"><input type="checkbox" data-change="ai" ${me.ai_ok && 'checked'}><span>Yozma ishlarni sun'iy intellekt (Google Gemini) tekshirsin</span></label>`}
      <button class="btn alt wide" data-act="add">Yana farzand qo'shish</button></div>`;
    const on = {
      kid: (e, b) => nav.replace('home', { c: b.dataset.id }),
      add: () => nav.go('register'),
      ai: async (e, b) => { await api('ai-consent', { ai_ok: b.checked }); me.ai_ok = b.checked; toast('Saqlandi'); },
      open: (e, b) => nav.go('task', { c: kid.id, a: b.dataset.id }),
      gap: (e, b) => nav.go('gap', { id: b.dataset.id }),
      refresh: () => nav.reload(),
    };
    if (kid.status !== 'active') {
      return { on, body: html`<header class="sheet"><h1>${kid.name}</h1><p class="soft">${me.class_name}</p></header>${chips}
        <div class="card" style="margin-top:16px"><h3>So'rov ustozga yuborildi</h3><p class="soft">Ustoz tasdiqlagach, Telegram'da xabar keladi va topshiriqlar shu yerda ochiladi.</p>
        <button class="btn alt wide" style="margin-top:12px" data-act="refresh">Yangilash</button></div>${foot}` };
    }
    const d = await api(`child/${kid.id}`);
    const todo = d.assignments.filter((a) => !a.status).reverse(), done = d.assignments.filter((a) => a.status);
    const fresh = todo.filter((a) => new Date(a.due_at) > new Date()), late = todo.filter((a) => new Date(a.due_at) <= new Date());
    const due = d.gaps.filter((g) => !g.closed && g.due), wait = d.gaps.filter((g) => !g.closed && !g.due), closed = d.gaps.filter((g) => g.closed);
    const task = (a, isLate) => html`<button class="row" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic} · ${a.n} savol</span></span>
      <span class="tag ${isLate ? 'no' : 'warn'}">${isLate ? 'kechikdi' : `${day(a.due_at)} ${hm(a.due_at)}`}</span></button>`;
    return { on, body: html`<header class="sheet"><h1>${kid.name}</h1><p class="soft">${me.class_name}</p>
        <div class="stats"><span><b>${d.stars}</b><span class="soft">yulduz</span></span><span><b>${done.length}</b><span class="soft">topshirilgan ish</span></span><span><b>${d.days}</b><span class="soft">faol kun</span></span></div></header>${chips}
      <h2>Bajarish kerak</h2>
      ${fresh.length ? html`<div class="list">${fresh.map((a) => task(a))}</div>` : html`<div class="card soft">Hozircha yangi topshiriq yo'q.</div>`}
      ${late.length > 0 && html`<h2>Muddati o'tgan</h2><div class="list">${late.map((a) => task(a, true))}</div>`}
      ${due.length > 0 && html`<h2>Qayta shug'ullanamiz</h2><div class="list">${due.map((g) => html`<button class="row" data-act="gap" data-id="${g.id}"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}</span></span><span class="tag">${g.level}/3 bosqich</span></button>`)}</div>`}
      ${wait.length > 0 && html`<h2>Keyingi takrorlash</h2><div class="list">${wait.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject} · ${day(g.next_at)}</span></span><span class="tag">${g.level}/3 bosqich</span></div>`)}</div>`}
      ${closed.length > 0 && html`<h2>O'zlashtirilgan mavzular</h2><div class="list">${closed.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}</span></span><span class="tag ok">o'zlashtirildi</span></div>`)}</div>`}
      ${d.bySubject.length > 0 && html`<h2>Fanlar bo'yicha natija</h2><div class="card">${d.bySubject.map((s) => html`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between"><span>${s.subject}</span><b>${s.pct}%</b></div>${bar(s.pct)}</div>`)}</div>`}
      ${done.length > 0 && html`<h2>Topshirilgan ishlar</h2><div class="list">${done.map((a) => html`<button class="row" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic}</span></span>
        ${a.status === 'done' ? mark(a.grade) : html`<span class="tag warn">tekshirilmoqda</span>`}</button>`)}</div>`}${foot}` };
  },

  async task(me, { c, a }, nav) {
    const d = await api(`child/${c}/a/${a}`);
    return d.submission ? result(d) : solve(d, c, nav);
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
              <div class="card" style="margin-top:16px">${r.closed ? "Bu mavzu to'liq o'zlashtirildi." : r.passed ? "Yaxshi natija. Esdan chiqmasligi uchun bu mavzu bir necha kundan keyin yana qaytadi." : 'Pastdagi izohlarni birga o\'qib chiqing. Ertaga shu mavzudan yangi mashq ochiladi.'}</div>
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

function result({ assignment: a, submission: s, questions }) {
  return { on: {}, body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1></header>
    <div class="card result" style="margin-top:16px">${s.status === 'done' ? html`${mark(s.grade, true)}<div><h3>${s.pct}% to'g'ri</h3><p class="soft">${s.grade >= 4 ? 'Barakalla, shunday davom eting!' : "Xatolarni birga ko'rib chiqing, keyin takrorlash mashqini bajaring."}${s.late ? ' Kechikib topshirilgan.' : ''}</p></div>`
      : html`<div><h3>Topshirildi</h3><p class="soft">${s.status === 'ai' ? "Yozma javoblar tekshirilmoqda." : "Yozma javoblarni ustoz tekshiradi."} Baho chiqqanda Telegram'da xabar keladi.</p></div>`}</div>
    ${s.teacher_comment && html`<div class="card"><b>Ustoz izohi</b><p class="q">${s.teacher_comment}</p></div>`}
    ${questions.map(answered)}` };
}

function solve({ assignment: a, questions }, c, nav) {
  const key = `draft:${c}:${a.id}`, photos = {};
  const read = (form) => { const f = new FormData(form); return Object.fromEntries(questions.map((q) => [q.id, String(f.get(`q${q.id}`) || '')])); };
  return {
    body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1><p class="soft">Muddat: ${day(a.due_at)}, ${hm(a.due_at)}</p></header>
      ${a.note && html`<div class="card q" style="margin-top:16px">${a.note}</div>`}
      <form data-act="send" data-input="save" style="margin-top:16px">${questions.map((q, i) => question(q, i, `q${q.id}`))}<button class="btn wide">Topshirish</button>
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
        const btn = $('button.btn.wide', form); btn.textContent = 'Tekshirilmoqda…';
        try {
          const r = await api(`child/${c}/a/${a.id}`, { answers: Object.fromEntries(questions.map((q) => [q.id, { text: v[q.id], photo: photos[q.id] }])) });
          localStorage.removeItem(key);
          nav.show(result(r));
        } finally { btn.textContent = 'Topshirish'; }
      },
    },
  };
}
