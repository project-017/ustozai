import { html, api, $, $$, toast, shrink, day, hm, isoDate, mark, bar, meter, empty, photoUrl, ask, tgApp, session } from './ui.js';
import { certViews } from './teacher-certs.js';

const TYPES = { choice: 'Variantli', short: 'Qisqa javob', open: 'Yozma ish' };
const STATUS = { draft: ['qoralama', ''], scheduled: ['rejada', 'warn'], published: ['chiqqan', 'ok'] };
const PROMPT = `4-sinf uchun [FAN] fanidan "[MAVZU]" mavzusida 8 ta savol tuz. O'zbek tilida, lotin alifbosida. Faqat quyidagi ko'rinishda yoz:
1. Savol matni
A) variant
B) variant
C) variant
D) variant
Javob: B
Izoh: qisqa tushuntirish
Ko'nikma: tekshirilayotgan ko'nikma
Variantsiz savolda A-D qatorlarini yozma.`;

const workRow = (w, act = 'review') => html`<button class="row" data-act="${w.sid ? act : ''}" data-id="${w.sid}" ${!w.sid && 'disabled'}><span class="grow"><b>${w.name || w.subject}</b>${w.topic && html`<span class="soft">${w.topic}</span>`}${w.late && html`<span class="soft">kechikib topshirgan</span>`}</span>
  ${w.status === 'done' ? mark(w.grade) : w.status ? html`<span class="tag warn">${w.status === 'ai' ? 'AI tekshirmoqda' : 'tekshirish kerak'}</span>` : html`<span class="tag no">topshirmagan</span>`}</button>`;

const shortDay = (d) => `${+d.slice(8)}.${d.slice(5, 7)}`;
const creds = (r) => html`<div class="card"><h3>Kirish ma'lumotlari</h3><p class="soft">Parol faqat hozir ko'rinadi. Nusxalab, ustozning o'ziga shaxsiy xabarda yuboring.</p>
  <p class="cred" id="cred">Bot: @${r.bot}<br>Login: <b>${r.login}</b><br>Parol: <b>${r.password}</b></p><button class="btn wide" data-act="copy">Nusxalash</button></div>`;

const WEEK = ['Ya', 'Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha'];
const plusDay = (n) => isoDate(Date.now() + n * 864e5);
const NUDGE = 3 * 36e5;
const nudged = (t) => t && Date.now() - new Date(t) < NUDGE;
async function remind(body) {
  const r = await api('t/remind', body), out = [];
  if (r.sent) out.push(`${r.sent} ta ota-onaga eslatma ketdi.`);
  if (r.wait) out.push(`${r.wait} tasiga oxirgi 3 soatda yuborilgan.`);
  if (r.failed) out.push(`${r.failed} tasiga yetmadi: botni to'xtatgan bo'lishi mumkin.`);
  toast(out.join(' ') || 'Hamma topshirgan');
}
const trend = (now, was) => (now === null || was === null || was === undefined ? '' : now === was ? "Oldingi davr bilan bir xil" : `Oldingi davrdan ${Math.abs(now - was)}% ${now > was ? 'yuqori' : 'past'}`);
const REPLIES = ['Barakalla, a\'lo ish!', "Yaxshi, yana harakat qiling.", "Yozuvga e'tibor bering.", 'Xatolar ustida qayta ishlang.', "Yechimni to'liq yozing."];
const NEWS = [
  ['Kunlik eslatma', "Hurmatli ota-onalar! Bugungi topshiriqlarni belgilangan vaqtgacha topshirishni unutmang."],
  ['Minnatdorchilik', "Hurmatli ota-onalar! Farzandlaringizga yordam berayotganingiz uchun rahmat. Topshiriqlar yaxshi bajarilyapti."],
  ["Kitob o'qish", "Hurmatli ota-onalar! Bugun farzandingiz 20 daqiqa ovoz chiqarib kitob o'qisin va o'qiganini so'zlab bersin."],
  ["Yig'ilish", "Hurmatli ota-onalar! Ertaga soat 18:00 da onlayn yig'ilish bo'ladi. Havolani shu yerga yuboraman."],
];
const addText = (el, t) => { el.value = `${el.value.trim()} ${t}`.trim(); };

// Jurnal: tanlangan bo'lim va ochilgan o'quvchi, ish tekshirib qaytganda ham saqlanadi
let tab = 'all', openId = '';
const comma = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const pip = (m) => (!m ? '' : m.status === 'done' ? 'on' : 'wait');
const result = (a, m) => (!m ? html`<div class="res"><span>${a.subject}</span><i>topshirmagan</i></div>`
  : html`<button class="res" data-act="review" data-id="${m.sid}"><span>${a.subject}</span>${m.status === 'done' ? mark(m.grade) : html`<b>${m.status === 'ai' ? 'AI tekshirmoqda' : "ko'rish"}</b>`}</button>`);
const check = (r) => html`<button class="row slim" data-act="review" data-id="${r.id}"><span class="grow"><b>${r.name}</b><span class="soft">${r.subject}</span></span><span class="tag warn">tekshirish</span></button>`;
const nudgeBtn = (s) => (nudged(s.nudged_at) ? html`<span class="tag">${hm(s.nudged_at)} da eslatildi</span>` : html`<button class="btn alt small" data-act="nudge" data-id="${s.id}">Eslatish</button>`);
const pupil = (s, list) => html`<details class="pupil" data-id="${s.id}" ${String(s.id) === openId && 'open'}><summary><span class="grow"><b>${s.name}</b>
${list.length > 1 && html`<span class="pips" aria-hidden="true">${list.map((a) => html`<i class="${pip(s.marks[a.id])}"></i>`)}</span>`}</span>
    ${list.length > 1 && html`<span class="num" aria-label="${list.length} tadan ${s.n} ta topshirilgan">${s.n}/${list.length}</span>`}${s.avg ? mark(comma(s.avg)) : html`<span class="mark none" aria-label="Baho yo'q">–</span>`}</summary>
  <div class="results">${list.map((a) => result(a, s.marks[a.id]))}</div>${s.miss.length > 0 && html`<div class="foot">${nudgeBtn(s)}</div>`}</details>`;
const debtor = (s, list) => html`<div class="row"><span class="grow"><b>${s.name}</b><span class="soft">${!s.n && list.length > 1 ? 'hech birini topshirmagan' : s.miss.length > 3 ? `${s.miss.length} ta ish qoldi` : s.miss.map((a) => a.subject).join(', ')}</span></span>${nudgeBtn(s)}</div>`;
const work = (a, total, same) => html`<button class="row work" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic}</span>${!same && html`<span class="soft">${day(a.due_at)} ${hm(a.due_at)} gacha</span>`}${bar(total && 100 * a.n / total)}</span>
  <span class="num">${a.n}/${total}<small>${a.pct === null ? 'baho yo\'q' : `${a.pct}%`}</small></span></button>`;

export const teacherViews = {
  ...certViews,
  async sub(me, _, nav) {
    if (me.lock && !me.is_admin) return { body: html`<header class="sheet"><h1>Bot vaqtincha to'xtatilgan</h1></header><div class="card">Bosh ustozga murojaat qiling.</div>` };
    const s = await api('t/sub'), dmy = (d) => d.split('-').reverse().join('.'), som = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, ' ')} so'm`, wait = s.payments.find((p) => p.status === 'pending');
    const say = s.lock === 'paused' ? "Bot administrator tomonidan to'xtatilgan" : s.lock ? "Obuna tugagan, bot to'xtagan" : s.left < 0 ? `Obuna tugagan. Yana ${s.grace + s.left} kun ishlaydi` : s.left === 0 ? 'Bugun oxirgi kun' : `${s.left} kun qoldi`;
    let img = null;
    return {
      body: html`<header class="sheet"><h1>Obuna</h1><p class="soft">${say}</p></header>
        <div class="kpis"><div><b>${dmy(s.until)}</b><span class="soft">gacha faol</span></div><div><b>${som(s.price)}</b><span class="soft">bir oyga</span></div></div>
        ${s.lock && html`<div class="note warn" style="margin-bottom:12px">Ma'lumotlar saqlanib turibdi. ${s.lock === 'paused' ? 'Administrator bilan bog\'laning.' : "To'lov tasdiqlangach, bot o'sha joyidan davom etadi."}</div>`}
        ${s.lock === 'paused' ? '' : wait ? html`<div class="card"><h3>To'lovingiz tekshirilmoqda</h3><p class="soft">${som(wait.amount)}, ${wait.months} oy. Tasdiqlangach, bot chatiga xabar keladi.</p></div>` : !s.card ? html`<div class="card">To'lov uchun administrator bilan bog'laning.</div>` : html`<form class="card" data-act="pay"><h3>To'lov qilish</h3>
          <label class="f">Necha oyga<select name="m" data-change="sum">${[1, 3, 6, 12].map((n) => html`<option value="${n}">${n} oy: ${som(s.price * n)}</option>`)}</select></label>
          <p style="margin-top:14px">Shu kartaga <b id="sum">${som(s.price)}</b> o'tkazing:</p><p class="cred" id="card" style="margin:6px 0 0"><b>${s.card}</b><br>${s.holder}</p><button type="button" class="btn alt small" style="margin-top:8px" data-act="copy">Karta raqamini nusxalash</button>
          <label class="f">To'lov cheki rasmi<input type="file" name="f" accept="image/*" data-change="photo" required></label><div id="ph"></div><label class="f">Izoh (ixtiyoriy)<input name="n" maxlength="200"></label><button class="btn wide" style="margin-top:14px">Chekni yuborish</button></form>`}
        ${s.support && html`<button class="btn alt wide" data-act="help">Administratorga yozish</button>`}
        ${s.payments.length > 0 && html`<h2>To'lovlar tarixi</h2><div class="list">${s.payments.map((p) => html`<div class="row"><span class="grow"><b>${som(p.amount)}</b><span class="soft">${p.months} oy, ${day(p.created_at)}</span></span><span class="tag ${{ paid: 'ok', pending: 'warn', rejected: 'no' }[p.status]}">${{ paid: `${p.until && dmy(p.until)} gacha`, pending: 'tekshirilmoqda', rejected: 'tasdiqlanmadi' }[p.status]}</span></div>`)}</div>`}
        ${me.lock && html`<button class="btn bad wide" style="margin-top:16px" data-act="out">Chiqish</button>`}`,
      on: {
        sum: (e, x) => { $('#sum').textContent = som(s.price * x.value); },
        photo: async (e, x) => { img = x.files[0] ? await shrink(x.files[0]) : null; $('#ph').innerHTML = html`${img && html`<img class="photo" src="${img}" alt="Tanlangan chek">`}`; },
        copy: async () => { await navigator.clipboard.writeText(s.card); toast('Nusxalandi'); },
        help: () => tgApp.openTelegramLink(`https://t.me/${s.support}`),
        pay: async (e, f) => { if (!img) throw new Error('Chek rasmini tanlang'); await api('t/pay', { months: f.m.value, image: img, note: f.n.value }); toast("Chek yuborildi. Tasdiqlangach, xabar beramiz."); await nav.refresh(); },
        out: async () => { await api('t/logout', {}); session.set(''); await nav.login(); },
      },
    };
  },
  login: (me, _, nav) => ({
    body: html`<div class="login"><div><img src="/ustoz/owl.svg" alt=""><h1>Bilimdon Ustoz</h1><p class="soft">Sinf jurnali, topshiriqlar va tahlil. Faqat ustozlar uchun.</p></div>
      <form data-act="login"><label class="f">Login<input name="l" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="30"></label>
        <label class="f">Parol<input name="p" type="password" autocomplete="current-password" required maxlength="100"></label>
        <label class="check"><input type="checkbox" data-change="eye">Parolni ko'rsatish</label>
        <p class="err" role="alert"></p><button class="btn wide">Kirish</button></form></div>`,
    on: {
      eye: (e, c) => { $('[name=p]').type = c.checked ? 'text' : 'password'; },
      async login(e, f) {
        $('.err').textContent = '';
        try { session.set((await api('t/login', { login: f.l.value, password: f.p.value })).token); } catch (x) { $('.err').textContent = x.message; return; }
        await nav.reload();
      },
    },
  }),

  password: (me, _, nav) => ({
    body: html`<header class="sheet"><h1>${me.must_change ? "O'zingizga yangi parol qo'ying" : 'Parolni almashtirish'}</h1><p class="soft">${me.must_change ? 'Sizga berilgan parol vaqtinchalik. Endi uni faqat o\'zingiz biladiganiga almashtiring.' : 'Boshqa qurilmalardagi kirishlar yopiladi.'}</p></header>
      <form data-act="save"><label class="f">Hozirgi parol<input name="o" type="password" autocomplete="current-password" required></label>
        <label class="f">Yangi parol, kamida 8 ta belgi<input name="n" type="password" autocomplete="new-password" minlength="8" maxlength="100" required></label>
        <label class="f">Yangi parol yana bir marta<input name="r" type="password" autocomplete="new-password" required></label><button class="btn wide" style="margin-top:16px">Parolni saqlash</button></form>`,
    on: {
      async save(e, f) {
        if (f.n.value !== f.r.value) throw new Error('Yangi parollar bir xil emas');
        await api('t/password', { old: f.o.value, next: f.n.value }); toast('Parol almashtirildi'); await nav.reload();
      },
    },
  }),

  async today(me, _, nav) {
    const d = await api('t/home'), pg = d.pending_group;
    me.group = d.group;
    const list = d.today, same = list.every((a) => a.due_at === list[0].due_at);
    const pupils = d.journal.map((s) => {
      const done = Object.values(s.marks), graded = done.filter((m) => m.status === 'done');
      return { ...s, n: done.length, avg: graded.length ? graded.reduce((n, m) => n + m.grade, 0) / graded.length : null, miss: list.filter((a) => !s.marks[a.id]) };
    });
    const late = pupils.filter((s) => s.miss.length).sort((a, b) => b.miss.length - a.miss.length);
    const total = list.length * pupils.length, done = pupils.reduce((n, s) => n + s.n, 0);
    const graded = list.reduce((n, a) => n + a.graded, 0), avg = graded ? Math.round(list.reduce((n, a) => n + (a.pct || 0) * a.graded, 0) / graded) : null;
    const panel = () => (tab === 'subjects' ? html`<div class="list">${list.map((a) => work(a, d.students, same))}</div>`
      : tab === 'late' ? (!late.length ? empty('Hamma topshirgan. Barakalla!') : html`<div class="list">${late.map((s) => debtor(s, list))}</div>
          ${late.some((s) => !nudged(s.nudged_at)) && html`<button class="btn wide" style="margin-top:12px" data-act="nudgeAll">Hammasiga eslatish</button>`}`)
        : !pupils.length ? html`<div class="card soft">Hali o'quvchi qabul qilinmagan.</div>`
          : html`<div class="list">${pupils.map((s) => pupil(s, list))}</div>${list.length > 1 && html`<p class="key soft"><i class="on"></i>baholangan <i class="wait"></i>tekshirilmoqda <i></i>topshirmagan</p>`}`);
    const draw = () => {
      $$('.seg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === tab));
      const out = $('#jurnal'); if (!out) return;
      out.innerHTML = panel();
      $$('details', out).forEach((x) => x.addEventListener('toggle', () => { if (x.open) { $$('details[open]', out).forEach((y) => { if (y !== x) y.open = false; }); openId = x.dataset.id; } else if (openId === x.dataset.id) openId = ''; }));
    };
    return {
      body: html`<header class="sheet"><h1>${me.class_name}</h1><p class="soft">${isoDate().split('-').reverse().join('.')}, ${d.students} o'quvchi</p></header>
        ${!me.group && pg && html`<div class="card"><h3>«${pg.title}» guruhi ulanishni so'rayapti</h3><p class="soft">Sizning sinf guruhingiz bo'lsa, ulang. Topshiriqlar shu guruhga chiqadi.</p>
          <button class="btn wide" style="margin-top:12px" data-act="link">Guruhni ulash</button></div>`}
        ${!me.group && !pg && html`<div class="card"><h3>Sinf guruhini ulang</h3><p class="soft">Ota-onalar boti (@${me.parent_bot}) guruhga qo'shilgach, topshiriqlar guruhga chiqadi va ota-onalar ro'yxatdan o'tadi.</p>
          <button class="btn wide" style="margin-top:12px" data-act="group">Guruhga qo'shish</button></div>`}
        ${me.sub && me.sub.left <= 3 && html`<div class="card plan"><p><b>${me.sub.left < 0 ? 'Bot obunasi tugadi.' : me.sub.left === 0 ? 'Bot obunasining bugun oxirgi kuni.' : `Bot obunasi ${me.sub.left} kundan keyin tugaydi.`}</b></p><button class="btn alt small" data-act="sub">To'lash</button></div>`}
        ${total > 0 && html`<div class="kpis three"><div><b>${Math.round(100 * done / total)}%</b><span class="soft">${done}/${total} ish topshirildi</span></div><div><b>${avg === null ? '–' : `${avg}%`}</b><span class="soft">o'rtacha natija</span></div>
          <div><b>${d.review.length}</b><span class="soft">tekshirish kerak</span></div></div>`}
        ${!d.tomorrow && html`<div class="card plan"><p>Ertaga chiqadigan topshiriq yo'q</p><button class="btn alt small" data-act="tomorrow">Tuzish</button></div>`}
        <button class="btn ${!me.group && 'alt'} wide" data-act="new">Yangi topshiriq</button>
        ${d.pending.length > 0 && html`<h2>Yangi so'rovlar</h2><div class="list">${d.pending.map((p) => html`<div class="row"><span class="grow"><b>${p.name}</b><span class="soft">ota-ona: ${p.parent}</span></span>
          <button class="btn bad small" data-act="reject" data-id="${p.id}">Rad etish</button><button class="btn small" data-act="approve" data-id="${p.id}">Qabul</button></div>`)}</div>`}
        ${d.review.length > 0 && html`<h2>Tekshirishingiz kerak</h2><div class="list">${d.review.slice(0, 3).map(check)}${d.review.length > 3 && html`<details class="rest"><summary>Yana ${d.review.length - 3} ta ish</summary>${d.review.slice(3).map(check)}</details>`}</div>`}
        <h2>Jurnal</h2>
        ${!list.length ? empty("Hozir faol topshiriq yo'q. Topshiriq chiqqach, kim topshirgani va bahosi shu yerda ko'rinadi.") : html`<p class="soft due">${list.length > 1 ? `${list.length} ta faol topshiriq` : `${list[0].subject}: ${list[0].topic}`}${same && html`, <span class="nb">muddat ${day(list[0].due_at)} ${hm(list[0].due_at)} gacha</span>`}</p>
          <div class="seg">${[['all', "O'quvchilar"], ['subjects', 'Fanlar'], ['late', `Topshirmagan: ${late.length}`]].map(([k, t]) => html`<button data-act="tab" data-k="${k}">${t}</button>`)}</div><div id="jurnal"></div>`}
        <button class="btn alt wide" style="margin-top:20px" data-act="certs">Sertifikat tayyorlash</button>
        <div class="btns"><button class="btn alt" data-act="announce">E'lon yuborish</button><button class="btn alt" data-act="report">Bugungi hisobot</button></div>`,
      ready: draw,
      on: {
        tab: (e, b) => { tab = b.dataset.k; draw(); },
        group: () => tgApp.openTelegramLink(`https://t.me/${me.parent_bot}?startgroup=sinf`),
        link: async () => { await api('t/group', { id: pg.id }); toast('Guruh ulandi'); await nav.refresh(); },
        new: () => nav.go('edit'),
        tomorrow: () => nav.go('edit', { date: plusDay(1) }),
        nudge: async (e, b) => { await remind({ student: b.dataset.id }); await nav.refresh(); },
        nudgeAll: async () => { if (await ask("Topshirmagan barcha o'quvchilarning ota-onasiga eslatma yuborilsinmi?")) { await remind({}); await nav.refresh(); } },
        open: (e, b) => nav.go('assignment', { id: b.dataset.id }),
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        approve: async (e, b) => { await api(`t/student/${b.dataset.id}`, { action: 'approve' }); toast('Qabul qilindi'); await nav.refresh(); },
        reject: async (e, b) => { if (await ask("So'rov rad etilsinmi?")) { await api(`t/student/${b.dataset.id}`, { action: 'remove' }); await nav.refresh(); } },
        sub: () => nav.go('sub'),
        certs: () => nav.go('certs'),
        announce: () => nav.go('announce'),
        report: async () => { await api('t/report', {}); toast('Hisobot bot chatiga yuborildi'); },
      },
    };
  },

  async stats(me, { days = 7 }, nav) {
    const d = await api(`t/stats/${days}`), k = d.kpi;
    const max = Math.max(1, ...d.grades.map((g) => g.n));
    const subj = d.subjects.map((s) => s.subject);
    const stars = d.students.filter((s) => s.done && !s.missed && s.avg >= 86).sort((a, b) => b.avg - a.avg || b.done - a.done).slice(0, 5);
    const plot = (key, title) => html`<div class="card"><h3>${title}</h3><div class="plot">${d.days.map((x, i) => html`<button data-act="pick" data-i="${i}" aria-label="${shortDay(x.date)}: ${x[key] === null ? "ma'lumot yo'q" : `${x[key]}%`}"><i style="height:${x[key] || 0}%"></i></button>`)}</div>
      <div class="xax"><span>${shortDay(d.days[0].date)}</span><span>${shortDay(d.days.at(-1).date)}</span></div><p class="read" data-read="${key}">Kunni tanlang, aniq raqam chiqadi.</p></div>`;
    return {
      body: html`<header class="sheet"><h1>Tahlil</h1><p class="soft">Shu kunlarda chiqqan topshiriqlar bo'yicha</p></header>
        <div class="chips">${[7, 14, 30].map((n) => html`<button class="chip" data-act="range" data-n="${n}" aria-pressed="${n === Number(days)}">${n} kun</button>`)}</div>
        ${!k.expected ? empty("Bu davrda topshiriq chiqmagan. Birinchi topshiriq chiqishi bilan tahlil shu yerda paydo bo'ladi.") : html`
        <div class="kpis"><div><b>${k.rate}%</b><span class="soft">topshirildi (${k.done}/${k.expected})${k.waiting > 0 && html`, ${k.waiting} tasining muddati hali kelmagan`}</span><span class="soft">${trend(k.expected > k.waiting ? Math.round(100 * k.done / (k.expected - k.waiting)) : null, d.prev.rate)}</span></div><div><b>${k.avg === null ? '–' : `${k.avg}%`}</b><span class="soft">o'rtacha natija</span><span class="soft">${trend(k.avg, d.prev.avg)}</span></div>
          <div><b>${k.late}</b><span class="soft">kechikkan ish</span></div><div><b>${k.practice}</b><span class="soft">takrorlash mashqi, ${k.practice_ok} tasi muvaffaqiyatli</span></div>
          <div><b>${k.gaps_open}</b><span class="soft">ochiq bo'shliq</span></div><div><b>${k.gaps_closed}</b><span class="soft">o'zlashtirilgan mavzu</span></div></div>
        ${d.attention.length > 0 && html`<h2>E'tibor kerak</h2><div class="list">${d.attention.map((s) => html`<button class="row" data-act="student" data-id="${s.id}"><span class="grow"><b>${s.name}</b><span class="soft">${s.missed ? `${s.missed} ta ish topshirilmagan` : "o'rtacha natijasi past"}</span></span>${s.avg !== null && html`<span class="tag ${s.avg < 56 && 'no'}">${s.avg}%</span>`}</button>`)}</div>`}
        ${stars.length > 0 && html`<h2>Eng yaxshi natijalar</h2><div class="list">${stars.map((s) => html`<button class="row" data-act="student" data-id="${s.id}"><span class="grow"><b>${s.name}</b><span class="soft">${s.done} ta ish, qarzi yo'q</span></span><span class="tag ok">${s.avg}%</span></button>`)}</div><button class="btn alt wide" style="margin-top:12px" data-act="praise">Tabrik matnini tayyorlash</button>`}
        <h2>Kunlar bo'yicha</h2>${plot('rate', 'Topshirilgan ishlar ulushi')}${plot('avg', "O'rtacha natija")}
        ${d.hard.length > 0 && html`<h2>Sinf qiynalgan mavzular</h2><div class="card">${d.hard.map((h, i) => html`<div class="topic">${meter(h.skill, h.pct, h.subject)}<button class="btn alt small" data-act="drill" data-i="${i}">Shu mavzuda topshiriq tuzish</button></div>`)}</div>`}
        <h2>Fanlar bo'yicha o'rtacha natija</h2><div class="card">${d.subjects.map((s) => meter(s.subject, s.avg, `${s.done}/${s.expected} topshirilgan`))}</div>
        <h2>Baholar soni</h2><div class="card">${d.grades.map((g) => html`<div class="meter"><div><span>«${g.grade}» baho</span><b>${g.n}</b></div><div class="bar"><i style="width:${100 * g.n / max}%"></i></div></div>`)}</div>
        <h2>O'quvchi va fanlar</h2><div class="journal heat"><table><thead><tr><th scope="col">O'quvchi</th>${subj.map((s) => html`<th scope="col"><span>${s}</span></th>`)}</tr></thead>
          <tbody>${d.students.map((s) => html`<tr><th scope="row">${s.name}</th>${subj.map((x) => { const v = s.subjects[x] ?? null; return html`<td style="${v !== null && `background:color-mix(in srgb, var(--fill) ${Math.round(v * .45)}%, var(--paper))`}">${v === null ? '–' : v}</td>`; })}</tr>`)}</tbody></table></div>
        <p class="soft" style="margin-top:8px">Raqamlar o'rtacha foiz. Katak qanchalik to'q bo'lsa, natija shuncha yuqori.</p>`}`,
      on: {
        praise: () => nav.go('announce', { text: `Oxirgi ${days} kunda eng yaxshi natija ko'rsatgan o'quvchilarimiz:\n\n${stars.map((s) => `⭐ ${s.name}`).join('\n')}\n\nBarakalla! Hammangizga omad!` }),
        drill: (e, b) => { const h = d.hard[b.dataset.i]; return nav.go('edit', { subject: h.subject, topic: h.skill }); },
        range: (e, b) => nav.replace('stats', { days: b.dataset.n }),
        student: (e, b) => nav.go('student', { id: b.dataset.id }),
        pick(e, b) {
          const x = d.days[b.dataset.i];
          $$('.plot button').forEach((y) => y.classList.toggle('on', y.dataset.i === b.dataset.i));
          $('[data-read=rate]').textContent = x.rate === null ? `${shortDay(x.date)}: topshiriq chiqmagan` : `${shortDay(x.date)}: ${x.rate}% (${x.done}/${x.expected} ish)`;
          $('[data-read=avg]').textContent = x.avg === null ? `${shortDay(x.date)}: baho yo'q` : `${shortDay(x.date)}: o'rtacha ${x.avg}%`;
        },
      },
    };
  },

  more: (me, _, nav) => ({
    body: html`<header class="sheet"><h1>${me.name}</h1><p class="soft">${me.is_admin ? 'Bosh ustoz' : 'Ustoz'}, login: ${me.login}</p></header><div class="list">
      ${[['certs', 'Sertifikatlar', "Shablondan rasm tayyorlab, guruhga yoki ota-onaga yuborish"], me.is_admin && ['teachers', 'Ustozlar', "Boshqa ustozlarga login va parol ochish"], ['announce', "E'lon yuborish", 'Guruhga yoki har bir ota-onaga'], ['csv', 'Baholar jurnali', 'Excel uchun fayl bot chatiga keladi'],
        me.is_admin && ['settings', 'Sozlamalar', "Sinf nomi, vaqtlar, fanlar, sun'iy intellekt"], me.sub && ['sub', 'Obuna', `${me.sub.until.split('-').reverse().join('.')} gacha faol`], ['password', 'Parolni almashtirish', "Shubha bo'lsa, darhol almashtiring"]].filter(Boolean)
    .map(([k, t, s]) => html`<button class="row" data-act="go" data-to="${k}"><span class="grow"><b>${t}</b><span class="soft">${s}</span></span></button>`)}</div>
      <button class="btn bad wide" style="margin-top:16px" data-act="out">Chiqish</button>`,
    on: {
      go: async (e, b) => { if (b.dataset.to !== 'csv') return nav.go(b.dataset.to); await api('t/export', {}); return toast('Jurnal bot chatiga fayl qilib yuborildi'); },
      out: async () => { if (await ask('Hisobdan chiqasizmi? Qayta kirguncha bot sizga hisobot yubormaydi.')) { await api('t/logout', {}); session.set(''); await nav.login(); } },
    },
  }),

  async teachers(me, _, nav) {
    const l = await api('t/teachers');
    const show = (r) => nav.show({ body: html`<header class="sheet"><h1>Login tayyor</h1></header>${creds(r)}<button class="btn alt wide" data-act="done">Ustozlar ro'yxatiga qaytish</button>`,
      on: { done: () => nav.refresh(), copy: async () => { await navigator.clipboard.writeText($('#cred').innerText); toast('Nusxalandi'); } } });
    const act = (b, action) => api(`t/teachers/${b.dataset.id}`, { action });
    return {
      body: html`<header class="sheet"><h1>Ustozlar</h1><p class="soft">Qo'shilgan ustoz topshiriq tuzadi, tekshiradi va barcha baholarni ko'radi. Sozlamalar va ustozlar ro'yxati faqat sizda qoladi.</p></header>
        <form class="card" data-act="add"><h3>Yangi ustoz qo'shish</h3><label class="f">Ism-familiya<input name="n" required minlength="3" maxlength="60" autocomplete="off"></label>
          <label class="f">Login (lotin harflari va raqam)<input name="l" required minlength="3" maxlength="30" pattern="[A-Za-z0-9._\\-]+" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="masalan: nodira"></label>
          <button class="btn wide" style="margin-top:14px">Login va parol yaratish</button></form>
        <h2>Ro'yxat</h2>${l.map((t) => html`<div class="card"><div style="display:flex;gap:10px;align-items:center"><span style="flex:1;min-width:0"><h3>${t.name}</h3><span class="soft">login: ${t.login}</span></span>
          <span class="tag ${!t.active ? 'no' : t.must_change ? 'warn' : 'ok'}">${t.me ? 'siz' : !t.active ? 'yopilgan' : t.must_change ? 'hali kirmagan' : 'faol'}</span></div>
          ${!t.me && html`<div class="btns"><button class="btn alt small" data-act="reset" data-id="${t.id}">Yangi parol</button><button class="btn alt small" data-act="${t.active ? 'block' : 'unblock'}" data-id="${t.id}">${t.active ? 'Kirishni yopish' : 'Kirishni ochish'}</button><button class="btn bad small" data-act="del" data-id="${t.id}">O'chirish</button></div>`}</div>`)}`,
      on: {
        add: async (e, f) => show(await api('t/teachers', { name: f.n.value, login: f.l.value })),
        reset: async (e, b) => { if (await ask('Eski parol ishlamay qoladi. Yangi parol yaratilsinmi?')) show(await act(b, 'reset')); },
        block: async (e, b) => { await act(b, 'block'); toast('Kirish yopildi'); await nav.refresh(); },
        unblock: async (e, b) => { await act(b, 'unblock'); toast('Kirish ochildi'); await nav.refresh(); },
        del: async (e, b) => { if (await ask("Ustoz ro'yxatdan o'chirilsinmi? U tuzgan topshiriqlar qoladi.")) { await act(b, 'delete'); await nav.refresh(); } },
      },
    };
  },

  async assignments(me, _, nav) {
    const l = await api('t/assignments');
    const kind = (a) => (a.status !== 'published' ? a.status : new Date(a.due_at) > new Date() ? 'open' : 'closed');
    const on = (a) => (a.status !== 'draft' && a.publish_at ? isoDate(a.publish_at) : '');
    const week = [0, 1, 2, 3, 4, 5, 6].map(plusDay);
    let pick = 'all', date = '', q = '';
    const row = (a) => html`<button class="row" data-act="open" data-id="${a.id}" data-st="${a.status}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic}</span>${a.publish_at && html`<span class="soft">${day(a.publish_at)} ${hm(a.publish_at)}</span>`}</span><span class="tag ${STATUS[a.status][1]}">${a.status === 'published' ? `${a.n} ta ish` : STATUS[a.status][0]}</span></button>`;
    const draw = () => {
      const list = l.filter((a) => (date ? on(a) === date : pick === 'all' || kind(a) === pick) && `${a.subject} ${a.topic}`.toLowerCase().includes(q));
      $$('.week button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === date));
      $$('.chip').forEach((b) => b.setAttribute('aria-pressed', !date && b.dataset.k === pick));
      $('#out').innerHTML = html`${date && html`<button class="btn alt wide" style="margin-bottom:12px" data-act="new">${shortDay(date)} kuniga topshiriq tuzish</button>`}
        ${list.length ? html`<div class="list">${list.map(row)}</div>` : html`<div class="card soft">${date ? 'Bu kunga topshiriq rejalashtirilmagan.' : 'Mos topshiriq topilmadi.'}</div>`}`;
    };
    return {
      body: html`<header class="sheet"><h1>Topshiriqlar</h1><p class="soft">Oldindan tuzib qo'ysangiz, vaqti kelganda o'zi chiqadi.</p></header>
        <button class="btn wide" data-act="new">Yangi topshiriq</button>
        <h2>Bir haftalik reja</h2><div class="week">${week.map((d) => { const n = l.filter((a) => on(a) === d).length; return html`<button data-act="day" data-d="${d}" aria-pressed="false" aria-label="${shortDay(d)}: ${n} ta topshiriq"><span>${WEEK[new Date(`${d}T12:00:00Z`).getUTCDay()]}</span><b>${+d.slice(8)}</b><i class="${n && 'has'}">${n || '–'}</i></button>`; })}</div>
        ${l.length ? html`<h2>Ro'yxat</h2><div data-input="find"><input type="search" placeholder="Fan yoki mavzuni qidirish" aria-label="Qidirish" style="margin:0 0 12px"></div>
        <div class="chips">${[['all', 'Hammasi'], ['open', 'Faol'], ['scheduled', 'Rejada'], ['draft', 'Qoralama'], ['closed', 'Tugagan']].map(([k, t]) => html`<button class="chip" data-act="pick" data-k="${k}">${t}</button>`)}</div><div id="out"></div>` : html`<div id="out" hidden></div><div style="margin-top:20px">${empty("Hali topshiriq yo'q. Birinchisini tuzing.")}</div>`}`,
      ready: draw,
      on: {
        new: () => nav.go('edit', date ? { date } : {}),
        day: (e, b) => { if (!l.length) return nav.go('edit', { date: b.dataset.d }); date = date === b.dataset.d ? '' : b.dataset.d; return draw(); },
        pick: (e, b) => { pick = b.dataset.k; date = ''; draw(); },
        find: (e) => { q = e.target.value.trim().toLowerCase(); draw(); },
        open: (e, b) => nav.go(b.dataset.st === 'published' ? 'assignment' : 'edit', { id: b.dataset.id }),
      },
    };
  },

  async assignment(me, { id }, nav) {
    const a = await api(`t/a/${id}`);
    return {
      body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1><p class="soft">Muddat: ${day(a.due_at)}, ${hm(a.due_at)}</p></header>
        ${a.students.some((s) => !s.sid) && html`<button class="btn alt wide" data-act="nudge">Topshirmaganlarga eslatish (${a.students.filter((s) => !s.sid).length})</button>`}
        <h2>O'quvchilar</h2>${a.students.length ? html`<div class="list">${a.students.map((s) => workRow(s))}</div>` : html`<div class="card soft">Hali o'quvchi qabul qilinmagan.</div>`}
        <h2>Savollar</h2>${a.questions.map((q, i) => html`<div class="card"><div style="display:flex;justify-content:space-between"><span class="soft">${i + 1}. ${TYPES[q.type]}</span>${q.pct !== null && html`<span class="tag ${q.pct >= 70 ? 'ok' : 'no'}">${q.pct}%</span>`}</div><p class="q">${q.text}</p>${q.answer && html`<p class="soft">Javob: ${q.answer}</p>`}</div>`)}
        <h2>Muddatni uzaytirish</h2><form class="card" data-act="due"><div class="two"><input type="date" name="d" value="${isoDate(a.due_at)}" aria-label="Sana"><input type="time" name="t" value="${hm(a.due_at)}" aria-label="Vaqt"></div><button class="btn alt wide" style="margin-top:10px">Saqlash</button></form>
        <div class="btns"><button class="btn alt" data-act="copy">Nusxa olish</button><button class="btn bad" data-act="del">O'chirish</button></div>`,
      on: {
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        nudge: async () => { if (await ask('Topshirmaganlarning ota-onasiga eslatma yuborilsinmi?')) await remind({ assignment: id }); },
        due: async (e, f) => { await api(`t/a/${id}/due`, { due_date: f.d.value, due_time: f.t.value }); toast('Muddat yangilandi'); await nav.refresh(); },
        copy: () => nav.go('edit', { copy: id }),
        del: async () => { if (await ask("Topshiriq va unga topshirilgan barcha ishlar o'chadi. Davom etasizmi?")) { await api(`t/a/${id}/delete`, {}); nav.back(); } },
      },
    };
  },

  async edit(me, { id, copy, subject, topic, date: on }, nav) {
    const src = id || copy ? await api(`t/a/${id || copy}`) : subject || topic ? { subject, topic, note: '', questions: [] } : null;
    const now = hm(new Date()), tomorrow = isoDate(Date.now() + 864e5), date = on || (now < me.publish_time ? isoDate() : tomorrow);
    const keep = id && src.publish_at;
    let qs = src ? src.questions.map(({ type, text, options, answer, explanation, skill }) => ({ type, text, options, answer, explanation, skill })) : [];
    let photo = null;

    const card = (q, i) => html`<div class="card" data-i="${i}"><div style="display:flex;justify-content:space-between;align-items:center"><b>${i + 1}-savol</b><button type="button" class="btn bad small" data-act="rm" data-i="${i}">O'chirish</button></div>
      <label class="f">Turi<select data-k="type" data-change="type">${Object.entries(TYPES).map(([k, v]) => html`<option value="${k}" ${k === q.type && 'selected'}>${v}</option>`)}</select></label>
      <label class="f">Savol<textarea data-k="text">${q.text}</textarea></label>
      ${q.type === 'choice' && html`<label class="f">Variantlar (to'g'risini belgilang)</label>${[0, 1, 2, 3].map((j) => html`<div style="display:flex;gap:10px;align-items:center"><input type="radio" name="ans${i}" value="${j}" aria-label="${j + 1}-variant to'g'ri" style="width:22px;height:22px;flex:none" ${q.options[j] && q.options[j] === q.answer && 'checked'}><input data-o="${j}" value="${q.options[j]}" aria-label="${j + 1}-variant"></div>`)}`}
      ${q.type !== 'choice' && html`<label class="f">${q.type === 'short' ? "To'g'ri javob (bir nechta bo'lsa | bilan ajrating)" : 'Namunaviy javob yoki mezon (ixtiyoriy)'}<input data-k="answer" value="${q.answer}"></label>`}
      <label class="f">Izoh (o'quvchi topshirgach ko'radi)<input data-k="explanation" value="${q.explanation}"></label>
      <label class="f">Ko'nikma (bo'shliqni aniqlash uchun)<input data-k="skill" value="${q.skill}" placeholder="Masalan: ko'paytirish jadvali"></label></div>`;

    const pull = () => { // formadagi o'zgarishlarni qs ga yig'adi
      $$('#qs [data-i].card').forEach((el) => {
        const q = qs[el.dataset.i], was = q.type;
        $$('[data-k]', el).forEach((x) => { q[x.dataset.k] = x.value; });
        if (was === 'choice') {
          const o = $$('[data-o]', el).map((x) => x.value.trim());
          const c = $('input[type=radio]:checked', el);
          q.answer = c ? o[c.value] : ''; q.options = o.filter(Boolean);
        }
      });
    };
    const draw = () => { $('#qs').innerHTML = html`${qs.map(card)}`; $('#cnt').textContent = `Savollar: ${qs.length} ta`; };
    const add = (l) => { pull(); qs.push(...l); draw(); toast(`${l.length} ta savol qo'shildi. Tekshirib chiqing.`); $('#cnt').scrollIntoView({ behavior: 'smooth' }); };
    const save = async (mode) => {
      pull();
      const f = $('#main');
      await api('t/a', { id, mode, subject: f.subject.value, topic: f.topic.value, note: f.note.value, questions: qs, publish_date: f.pd.value, publish_time: f.pt.value, due_date: f.dd.value, due_time: f.dt.value });
      toast({ draft: 'Qoralama saqlandi', now: 'Topshiriq chiqdi', plan: 'Rejaga qo\'yildi' }[mode]);
      nav.tab('assignments');
    };
    return {
      body: html`<header class="sheet"><h1>${id ? 'Topshiriqni tahrirlash' : 'Yangi topshiriq'}</h1></header>
        <form id="main" data-act="noop">
          <label class="f">Fan<select name="subject">${[...new Set([src?.subject, ...me.subjects].filter(Boolean))].map((s) => html`<option ${s === src?.subject && 'selected'}>${s}</option>`)}</select></label>
          <label class="f">Mavzu<input name="topic" maxlength="150" value="${src?.topic}" placeholder="Masalan: Kasrlarni qo'shish"></label>
          <label class="f">Ko'rsatma (ixtiyoriy)<textarea name="note" maxlength="1000" placeholder="Masalan: Darslikning 45-betini o'qing">${src?.note}</textarea></label>
          <h2>Savol qo'shish</h2>
          <div class="card"><h3>Sun'iy intellekt bilan</h3>
          ${me.ai ? html`<div class="two"><label class="f">Savollar soni<input type="number" name="count" min="3" max="15" value="8" inputmode="numeric"></label><label class="f">Qiyinlik<select name="level"><option>oson</option><option selected>o'rta</option><option>qiyin</option></select></label></div>
            <div style="margin-top:8px">${Object.entries(TYPES).map(([k, v]) => html`<label class="check"><input type="checkbox" name="kinds" value="${k}" ${k !== 'open' && 'checked'}>${v}</label>`)}</div>
            <label class="btn alt small">Darslik sahifasi rasmi<input type="file" accept="image/*" data-change="page" hidden></label> <span id="pg" class="soft"></span>
            <button type="button" class="btn wide" style="margin-top:12px" data-act="gen">Savollar tuzish</button>`
          : html`<p class="soft">Buning uchun Sozlamalarda Gemini kalitini kiriting. Kalitsiz ham savollarni matndan joylash yoki o'zingiz yozish mumkin.</p>`}</div>
          <details class="card"><summary><b>Matndan joylash</b></summary><p class="soft" style="margin-top:8px">Savollarni "1." kabi raqamlang, "Javob:" qatorini qo'shing.</p>
            <textarea id="paste" aria-label="Savollar matni" style="min-height:150px" placeholder="1. 25 × 4 = ?&#10;A) 90&#10;B) 100&#10;Javob: B"></textarea>
            <div class="btns"><button type="button" class="btn alt small" data-act="prompt">AI uchun so'rovni nusxalash</button><button type="button" class="btn small" data-act="parse">Qo'shish</button></div></details>
          <button type="button" class="btn alt wide" data-act="one">Bitta savolni o'zim yozaman</button>
          <h2 id="cnt">Savollar: 0 ta</h2><div id="qs"></div>
          <h2>Vaqt</h2><div class="card"><div class="two"><label class="f">Chiqish sanasi<input type="date" name="pd" value="${keep ? isoDate(src.publish_at) : date}"></label><label class="f">Soat<input type="time" name="pt" value="${keep ? hm(src.publish_at) : me.publish_time}"></label>
            <label class="f">Muddat sanasi<input type="date" name="dd" value="${keep ? isoDate(src.due_at) : date}"></label><label class="f">Soat<input type="time" name="dt" value="${keep ? hm(src.due_at) : me.due_time}"></label></div></div>
          <button type="button" class="btn wide" data-act="plan">Rejaga qo'yish</button>
          <div class="btns"><button type="button" class="btn alt" data-act="draft">Qoralama</button><button type="button" class="btn alt" data-act="now">Hozir chiqarish</button></div>
          ${id && html`<button type="button" class="btn bad wide" style="margin-top:8px" data-act="del">O'chirish</button>`}
        </form>`,
      ready: draw,
      on: {
        noop() {},
        async gen(e, b) {
          const f = $('#main'); b.textContent = 'Tuzilmoqda, 1 daqiqagacha…';
          try {
            const r = await api('t/generate', { subject: f.subject.value, topic: f.topic.value, note: f.note.value, count: f.count.value, level: f.level.value, kinds: $$('[name=kinds]:checked').map((x) => x.value), photo });
            add(r.questions);
          } finally { b.textContent = 'Savollar tuzish'; }
        },
        page: async (e, i) => { if (i.files[0]) { photo = await shrink(i.files[0]); $('#pg').textContent = "rasm qo'shildi"; } },
        parse: async () => { add((await api('t/parse', { text: $('#paste').value })).questions); $('#paste').value = ''; },
        prompt: async () => { const f = $('#main'); await navigator.clipboard.writeText(PROMPT.replace('[FAN]', f.subject.value).replace('[MAVZU]', f.topic.value || '...')); toast("So'rov nusxalandi. Uni istalgan AI chatga joylang, javobini shu yerga qo'ying."); },
        one: () => { pull(); qs.push({ type: 'choice', text: '', options: [], answer: '', explanation: '', skill: '' }); draw(); $('#qs .card:last-child').scrollIntoView({ behavior: 'smooth' }); },
        rm: (e, b) => { pull(); qs.splice(b.dataset.i, 1); draw(); },
        type: () => { pull(); draw(); },
        plan: () => save('plan'), draft: () => save('draft'),
        now: async () => { if (await ask('Topshiriq hoziroq guruhga chiqsinmi?')) await save('now'); },
        del: async () => { if (await ask("Topshiriq o'chirilsinmi?")) { await api(`t/a/${id}/delete`, {}); nav.back(); } },
      },
    };
  },

  async review(me, { id }, nav) {
    const s = await api(`t/s/${id}`);
    return {
      body: html`<header class="sheet"><p class="soft">${s.subject}: ${s.topic}</p><h1>${s.name}</h1>${s.waiting > 0 && html`<p class="soft">Yana ${s.waiting} ta ish tekshirishni kutyapti</p>`}</header>
        <form data-act="save">${s.answers.map((a, i) => html`<div class="card" data-id="${a.id}"><p class="soft">${i + 1}. ${TYPES[a.type]}</p><p class="q"><b>${a.text}</b></p>
          <div class="note">${a.given || (a.photo ? 'Rasm yuborilgan' : 'Javob yozilmagan')}</div>${a.photo && html`<div data-ph="${a.id}"></div>`}
          ${a.answer && html`<p class="soft" style="margin-top:8px">${a.type === 'open' ? 'Namuna' : "To'g'ri javob"}: ${a.answer}</p>`}
          <label class="f">Ball (0–100%)<input type="number" data-s min="0" max="100" inputmode="numeric" required value="${a.score === null ? '' : Math.round(a.score * 100)}"></label>
          <div class="quick">${[[0, "Noto'g'ri"], [50, 'Yarmi'], [100, "To'g'ri"]].map(([v, l]) => html`<button type="button" class="btn alt small" data-act="score" data-v="${v}">${l}</button>`)}</div>
          <label class="f">Izoh ${a.by_ai && "(sun'iy intellekt yozgan)"}<textarea data-c style="min-height:60px">${a.comment}</textarea></label></div>`)}
          <div class="card"><label class="f" style="margin-top:0">Baho<select name="g"><option value="">Ballga qarab avtomatik</option>${[5, 4, 3, 2].map((g) => html`<option value="${g}" ${s.teacher_grade === g && 'selected'}>${g}</option>`)}</select></label>
          <label class="f">Umumiy izoh<textarea name="c">${s.teacher_comment}</textarea></label><div class="chips wrap">${REPLIES.map((r) => html`<button type="button" class="chip" data-act="reply">${r}</button>`)}</div></div>
          <button class="btn wide">Saqlash va ota-onaga yuborish</button>${s.next && html`<p class="soft" style="text-align:center;margin-top:8px">Saqlangach, keyingi ish ochiladi.</p>`}</form>`,
      ready(root) {
        for (const a of s.answers.filter((x) => x.photo)) {
          photoUrl(a.id).then((u) => { const i = new Image(); i.className = 'photo'; i.alt = 'Daftar rasmi'; i.src = u; $(`[data-ph="${a.id}"]`, root)?.append(i); }).catch((e) => toast(e.message));
        }
      },
      on: {
        async save(e, f) {
          await api(`t/s/${id}`, { teacher_grade: f.g.value, teacher_comment: f.c.value, answers: $$('[data-id]', f).map((x) => ({ id: x.dataset.id, score: $('[data-s]', x).value === '' ? null : $('[data-s]', x).value / 100, comment: $('[data-c]', x).value })) });
          toast('Saqlandi, ota-onaga xabar yuborildi');
          if (s.next) await nav.replace('review', { id: s.next }); else await nav.back();
        },
        score: (e, b) => { $('[data-s]', b.closest('.card')).value = b.dataset.v; },
        reply: (e, b) => addText($('[name=c]'), b.textContent),
      },
    };
  },

  async students(me, _, nav) {
    const l = await api('t/students');
    let by = 'name', q = '';
    const order = { name: () => 0, low: (a, b) => (a.avg ?? 9) - (b.avg ?? 9), top: (a, b) => (b.avg ?? 0) - (a.avg ?? 0), gaps: (a, b) => b.gaps - a.gaps };
    const draw = () => {
      const list = l.filter((s) => `${s.name} ${s.parent}`.toLowerCase().includes(q)).sort(order[by]);
      $$('.chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === by));
      $('#out').innerHTML = html`${list.length ? html`<div class="list">${list.map((s) => html`<button class="row" data-act="open" data-id="${s.id}"><span class="grow"><b>${s.name}</b><span class="soft">${s.status === 'pending' ? 'tasdiqlash kutilmoqda' : `${s.n} ta ish${s.gaps ? `, ${s.gaps} ta bo'shliq` : ''}`}</span></span>${s.avg !== null && html`<b>${s.avg.toFixed(1)}</b>`}</button>`)}</div>` : html`<div class="card soft">Bunday o'quvchi topilmadi.</div>`}`;
    };
    return {
      body: html`<header class="sheet"><h1>O'quvchilar</h1><p class="soft">${l.filter((s) => s.status === 'active').length} nafar</p></header>
        ${l.length ? html`<div data-input="find"><input type="search" placeholder="O'quvchi yoki ota-ona ismi" aria-label="Qidirish" style="margin:0 0 12px"></div>
        <div class="chips">${[['name', "Ism bo'yicha"], ['low', 'Past baho oldin'], ['top', 'Yuqori baho oldin'], ['gaps', "Bo'shlig'i ko'p"]].map(([k, t]) => html`<button class="chip" data-act="sort" data-k="${k}">${t}</button>`)}</div><div id="out"></div>` : empty("Ota-onalar guruhdagi tugma orqali ro'yxatdan o'tgach, shu yerda ko'rinadi.")}`,
      ready: () => l.length && draw(),
      on: {
        sort: (e, b) => { by = b.dataset.k; draw(); },
        find: (e) => { q = e.target.value.trim().toLowerCase(); draw(); },
        open: (e, b) => nav.go('student', { id: b.dataset.id }),
      },
    };
  },

  async student(me, { id }, nav) {
    const s = await api(`t/student/${id}`);
    const act = async (b) => { await api(`t/student/${id}`, b); };
    // Qo'shilishidan oldin muddati o'tgan topshiriqlar hisobga olinmaydi
    const own = s.works.filter((w) => w.sid || new Date(w.due_at) > new Date(s.created_at)), done = own.filter((w) => w.sid), graded = done.filter((w) => w.pct !== null);
    const owed = own.filter((w) => !w.sid && new Date(w.due_at) < new Date()).length;
    const mean = (l) => Math.round(l.reduce((n, w) => n + w.pct, 0) / l.length), last = graded.slice(0, 12).reverse();
    return {
      body: html`<header class="sheet"><h1>${s.name}</h1><p class="soft">ota-ona: ${s.parent}</p></header>
        ${s.status === 'pending' && html`<button class="btn wide" data-act="ok">Sinfga qabul qilish</button>`}
        ${s.status === 'active' && html`<button class="btn alt wide" data-act="report">Haftalik natijani ota-onaga yuborish</button><button class="btn alt wide" style="margin-top:10px" data-act="cert">Sertifikat berish</button>
        <details class="card" style="margin-top:12px"><summary><b>Ota-onaga xabar yozish</b></summary><form data-act="message"><label class="f">Matn<textarea name="t" required maxlength="2000" placeholder="Masalan: Bugun juda yaxshi ishladi, barakalla!"></textarea></label><p class="soft" style="margin-top:6px">Xabar bot orqali boradi. Javobini bot sizga yetkazmaydi.</p><button class="btn wide" style="margin-top:10px">Yuborish</button></form></details>`}
        ${own.length > 0 && html`<div class="kpis" style="margin-top:16px"><div><b>${done.length}/${own.length}</b><span class="soft">ish topshirgan</span></div><div><b>${graded.length ? `${mean(graded)}%` : '–'}</b><span class="soft">o'rtacha natija</span></div><div><b>${owed}</b><span class="soft">muddati o'tgan qarz</span></div><div><b>${done.filter((w) => w.late).length}</b><span class="soft">kechikkan ish</span></div></div>`}
        ${last.length > 0 && html`<h2>Oxirgi natijalar</h2><div class="card"><div class="plot">${last.map((w, i) => html`<button data-act="pick" data-i="${i}" aria-label="${w.subject}: ${w.pct}%"><i style="height:${Math.max(2, w.pct)}%"></i></button>`)}</div><p class="read" style="margin-top:8px">Ustunni bosing, qaysi ish ekani chiqadi.</p></div>
        <h2>Fanlar bo'yicha</h2><div class="card">${[...new Set(graded.map((w) => w.subject))].sort().map((x) => { const g = graded.filter((w) => w.subject === x); return meter(x, mean(g), `${g.length} ta ish`); })}</div>`}
        <h2>Shaxsiy qayd</h2><form class="card" data-act="note"><p class="soft">Faqat ustozlar ko'radi, ota-onaga chiqmaydi.</p><textarea name="n" maxlength="2000" aria-label="Qayd" style="min-height:76px" placeholder="Masalan: ko'paytirish jadvalini takrorlash kerak">${s.note}</textarea><button class="btn alt wide" style="margin-top:10px">Qaydni saqlash</button></form>
        <h2>Bilimidagi bo'shliqlar</h2>${s.gaps.length ? html`<div class="list">${s.gaps.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject}, ${g.n} marta mashq qilgan</span></span><span class="tag ${g.closed ? 'ok' : 'warn'}">${g.closed ? "o'zlashtirdi" : `${g.level}/3 bosqich`}</span></div>`)}</div>` : html`<div class="card soft">Hozircha bo'shliq aniqlanmagan.</div>`}
        <h2>Ishlari</h2>${s.works.length ? html`<div class="list">${s.works.map((w) => workRow(w))}</div>` : html`<div class="card soft">Hali topshiriq chiqmagan.</div>`}
        <h2>Ma'lumot</h2><form class="card" data-act="rename"><label class="f" style="margin-top:0">Ism-familiya<input name="n" value="${s.name}" maxlength="60"></label><button class="btn alt wide" style="margin-top:10px">Saqlash</button></form>
        <button class="btn bad wide" data-act="rm">Sinfdan chiqarish</button>`,
      on: {
        report: async () => { await api(`t/student/${id}/report`, {}); toast('Ota-onaga yuborildi'); },
        cert: () => nav.go('cert', { student: id }),
        message: async (e, f) => { await api(`t/student/${id}/message`, { text: f.t.value }); f.reset(); f.closest('details').open = false; toast('Ota-onaga yuborildi'); },
        note: async (e, f) => { await act({ action: 'note', note: f.n.value }); toast('Qayd saqlandi'); },
        pick(e, b) {
          const w = last[b.dataset.i];
          $$('.plot button').forEach((y) => y.classList.toggle('on', y === b));
          $('.read').textContent = `${w.subject}, ${w.topic}: ${w.pct}%, baho ${w.grade}`;
        },
        ok: async () => { await act({ action: 'approve' }); await nav.refresh(); },
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        rename: async (e, f) => { await act({ action: 'rename', name: f.n.value }); toast('Saqlandi'); await nav.refresh(); },
        rm: async () => { if (await ask(`${s.name} sinfdan chiqarilsinmi?`)) { await act({ action: 'remove' }); nav.back(); } },
      },
    };
  },

  announce: (me, { text }, nav) => ({
    body: html`<header class="sheet"><h1>E'lon yuborish</h1><p class="soft">Tayyor matnni tanlab, o'zingizga moslang.</p></header><div class="chips">${NEWS.map(([k], i) => html`<button class="chip" data-act="tpl" data-i="${i}">${k}</button>`)}</div><form data-act="send"><label class="f">Matn<textarea name="t" required maxlength="3000" style="min-height:180px">${text}</textarea></label>
      <label class="f">Kimga<select name="to"><option value="group">Sinf guruhiga</option><option value="parents">Har bir ota-onaga shaxsiy</option></select></label><button class="btn wide" style="margin-top:14px">Yuborish</button></form>`,
    on: { tpl: (e, b) => { $('[name=t]').value = NEWS[b.dataset.i][1]; }, async send(e, f) { const r = await api('t/announce', { text: f.t.value, to: f.to.value }); toast(f.to.value === 'group' ? 'Guruhga yuborildi' : `${r.sent} ota-onaga yuborildi`); nav.back(); } },
  }),

  async settings(me, _, nav) {
    const s = await api('t/settings');
    return {
      body: html`<header class="sheet"><h1>Sozlamalar</h1><p class="soft">${s.group ? `Guruh: ${s.group}` : 'Guruh ulanmagan'}</p></header>
        <form data-act="save"><label class="f">Sinf nomi<input name="c" value="${s.class_name}" maxlength="40"></label>
          <div class="two"><label class="f">Topshiriq vaqti<input type="time" name="p" value="${s.publish_time}"></label><label class="f">Topshirish muddati<input type="time" name="d" value="${s.due_time}"></label></div>
          <label class="f">Fanlar (har biri yangi qatorda)<textarea name="s" style="min-height:220px">${s.subjects.join('\n')}</textarea></label><button class="btn wide" style="margin-top:12px">Saqlash</button></form>
        <h2>Sun'iy intellekt (Gemini)</h2><form class="card" data-act="key"><p>${s.ai ? 'Kalit ulangan va ishlayapti.' : 'Kalit ulanmagan. Yozma ishlarni o\'zingiz tekshirasiz.'}</p>
          <p class="soft">Kalitni aistudio.google.com saytida «Get API key» orqali olasiz.</p>
          <label class="f">${s.ai ? 'Yangi kalit' : 'Kalit'}<input name="k" type="password" autocomplete="off" required></label><button class="btn wide" style="margin-top:10px">Tekshirish va ulash</button>
          ${s.ai_own && html`<button type="button" class="btn bad wide" style="margin-top:8px" data-act="nokey">Kalitni o'chirish</button>`}</form>`,
      on: {
        save: async (e, f) => { await api('t/settings', { class_name: f.c.value, publish_time: f.p.value, due_time: f.d.value, subjects: f.s.value.split('\n') }); toast('Saqlandi'); await nav.me(); },
        key: async (e, f) => { await api('t/ai-key', { key: f.k.value }); toast('Kalit ulandi'); await nav.me(); await nav.refresh(); },
        nokey: async () => { if (await ask("Kalit o'chirilsinmi?")) { await api('t/ai-key', { key: '' }); await nav.me(); await nav.refresh(); } },
      },
    };
  },
};
