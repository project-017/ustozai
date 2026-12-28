import { html, api, $, $$, toast, day, hm, isoDate, bar, empty, ask, tgApp, blobUrl } from './ui.js';

const sp = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ');
const som = (n) => `${sp(n)} so'm`;
const brief = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '').replace('.', ',')} mln` : n >= 1e4 ? `${Math.round(n / 1e3)} ming` : sp(n));
const dmy = (d) => d.split('-').reverse().join('.');
const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const STATE = { active: ['ok', "obuna faol"], trial: ['', 'sinovda'], free: ['', 'bepul'], late: ['warn', "muddati o'tdi"], unpaid: ['no', "to'lanmagan"], paused: ['no', "to'xtatilgan"] };
const tag = (b) => html`<span class="tag ${STATE[b.state][0]}">${STATE[b.state][1]}</span>`;
const MOOD = { live: ['ok', 'faol'], slow: ['warn', 'sust'], gone: ['no', 'kirmay qo\'ygan'], new: ['warn', 'hali kirmagan'] };
const mood = (b) => html`<span class="tag ${MOOD[b.mood][0]}">${MOOD[b.mood][1]}</span>`;
const seenText = (b) => (b.mood === 'new' ? "o'qituvchi hali kirmagan" : b.quiet === null ? 'faollik yo\'q' : b.quiet === 0 ? `oxirgi marta ${day(b.seen)} ${hm(b.seen)} da kirgan` : b.quiet <= 3 ? `${b.quiet} kun oldin kirgan` : `${b.quiet} kundan beri kirmagan`);
const USED = { topshiriq: 'Topshiriq tuzish', ai_savol: "Sun'iy intellekt bilan savol tuzish", tekshirish: 'Ishlarni tekshirish', elon: "Guruhga e'lon", hisobot: 'Hisobot yuborish', eslatma: 'Eslatma yuborish', xabar: 'Ota-onaga xabar', jurnal: 'Jurnalni yuklab olish', sertifikat: 'Sertifikat berish' };
// Ishlatilmagan funksiyalar ham ko'rinadi: nimani o'rgatish yoki olib tashlash kerakligi shundan bilinadi
const usage = (list, sub) => {
  const by = new Map(list.map((x) => [x.key, x])), max = Math.max(1, ...list.map((x) => x.n));
  return html`<div class="list">${Object.entries(USED).map(([k, t]) => [t, by.get(k) || { n: 0, bots: 0 }]).sort((a, z) => z[1].n - a[1].n).map(([t, x]) => html`<div class="row"><span class="grow"><b>${t}</b>${sub && html`<span class="soft">${x.bots} ta botda</span>`}${bar(x.n / max * 100)}</span><span class="sum">${sp(x.n)}</span></div>`)}</div>`;
};
const leftText = (b) => (b.left === null ? 'muddatsiz' : b.left < 0 ? `${-b.left} kun oldin tugagan` : b.left === 0 ? 'bugun oxirgi kun' : `${b.left} kun qoldi`);
const PAY = { pending: ['warn', 'kutilmoqda'], paid: ['ok', 'qabul qilingan'], rejected: ['no', 'rad etilgan'] };

// Ustunli grafik: ustun bosilsa, aniq qiymati pastda chiqadi
const chart = (id, list, label, fmt, axis = sp) => {
  const max = Math.max(...list.map((x) => x[1]), 0);
  if (!max) return html`<p class="soft">Bu davrda hali ma'lumot yo'q.</p>`;
  const step = 10 ** Math.floor(Math.log10(max));
  const top = Math.max(2, [1, 2, 4, 6, 8, 10].map((k) => k * step).find((v) => v >= max) || 2);
  return html`<div class="plot num" data-top="${axis(top)}" data-mid="${axis(top / 2)}">${list.map(([k, v]) => html`<button data-act="col" data-to="${id}" data-text="${label(k)}: ${fmt(v)}" aria-label="${label(k)}: ${fmt(v)}"><i style="height:${v ? Math.max(3, v / top * 100) : 0}%"></i></button>`)}</div>
    <div class="xax"><span>${label(list[0][0])}</span><span>${label(list.at(-1)[0])}</span></div><p class="read" id="${id}">Ustunni bosing, aniq soni chiqadi.</p>`;
};
const col = (e, b) => { $$('button', b.parentNode).forEach((x) => x.classList.toggle('on', x === b)); $(`#${b.dataset.to}`).textContent = b.dataset.text; };
const month = (m) => `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const botRow = (b) => html`<button class="row" data-act="bot" data-id="${b.id}"><span class="grow"><b>${b.name}</b><span class="soft">${[b.school, b.class_name].filter(Boolean).join(', ')}</span><span class="soft">${seenText(b)}</span><span class="soft">obuna: ${leftText(b)}</span></span>${b.problem ? html`<span class="tag no">nosoz</span>` : tag(b)}</button>`;

const share = (r) => `Assalomu alaykum! Botingiz tayyor.

1. O'qituvchi boti: https://t.me/${r.teacher}
Login: ${r.login}
Vaqtinchalik parol: ${r.password}
Botda Start tugmasini bosing, "Jurnal" tugmasi orqali kiring va o'zingizga yangi parol qo'ying.${r.reset ? '' : `

2. Ota-onalar boti: https://t.me/${r.parent}
Uni sinf guruhingizga qo'shing, keyin ilovada "Guruhni ulash" tugmasini bosing.

3. Ota-onalar guruhdagi tugma orqali ro'yxatdan o'tadi, siz ularni "Bugun" sahifasida qabul qilasiz.`}`;
// Parol faqat shu yerda bir marta ko'rinadi
const ready = (r, nav) => nav.show({
  body: html`<header class="sheet"><h1>${r.reset ? 'Yangi parol tayyor' : 'Bot tayyor'}</h1><p class="soft">${r.name}</p></header>
    ${r.problem && html`<div class="note no" style="margin-bottom:12px">${r.problem}\n\nBot sahifasidagi «Qayta o'rnatish» tugmasini bosing.</div>`}
    ${r.groups === false && html`<div class="note warn" style="margin-bottom:12px">Ota-onalar botini guruhga qo'shish yopiq. BotFather → /setjoingroups → @${r.parent} → Enable.</div>`}
    <div class="card cred" id="cred">@${r.teacher}<br>Login: <b>${r.login}</b><br>Parol: <b>${r.password}</b></div>
    <p class="soft" style="margin-bottom:12px">Parol qayta ko'rsatilmaydi. Hozir o'qituvchiga yuboring: xabarda qanday boshlash ham yozilgan.</p>
    <button class="btn wide" data-act="share">O'qituvchiga yuborish</button>
    <div class="btns"><button class="btn alt" data-act="copy">Nusxalash</button><button class="btn alt" data-act="open">Bot sahifasi</button></div>`,
  on: {
    share: () => { const u = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${r.teacher}`)}&text=${encodeURIComponent(share(r))}`; if (tgApp?.initData) tgApp.openTelegramLink(u); else window.open(u); },
    copy: async () => { await navigator.clipboard.writeText(share(r)); toast('Nusxalandi'); },
    open: () => nav.replace('bot', { id: r.id }),
  },
});

const botFields = (b) => html`<label class="f">O'qituvchining ism-familiyasi<input name="name" required minlength="3" maxlength="60" value="${b.name}" placeholder="Karimova Nodira" autocomplete="off"></label>
  <label class="f">Maktabi<input name="school" required maxlength="80" value="${b.school}" placeholder="Koson tumani, 15-maktab" autocomplete="off"></label>`;
const moreFields = (b) => html`<label class="f">Telefon (ixtiyoriy)<input name="phone" type="tel" maxlength="30" value="${b.phone}" autocomplete="off"></label>
  <label class="f">Izoh, faqat sizga ko'rinadi<textarea class="short" name="note" maxlength="300">${b.note}</textarea></label>`;
const val = (f) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));

const payRow = (p) => html`<div class="card"><div style="display:flex;gap:12px"><span style="flex:1;min-width:0"><h3>${p.name}</h3><span class="soft">${p.months} oy, ${day(p.created_at)} ${hm(p.created_at)}</span></span><span class="sum">${som(p.amount)}</span></div>
  ${p.note && html`<p class="soft">${p.note}</p>`}<div class="btns"><button class="btn alt small" data-act="receipt" data-id="${p.id}">Chek</button><button class="btn bad small" data-act="no" data-id="${p.id}">Rad etish</button><button class="btn small" data-act="ok" data-id="${p.id}">Tasdiqlash</button></div><div data-receipt="${p.id}"></div></div>`;
const payActs = (nav) => ({
  receipt: async (e, b) => { const to = $(`[data-receipt="${b.dataset.id}"]`), src = await blobUrl(`a/receipt/${b.dataset.id}`); to.innerHTML = html`<img class="photo" src="${src}" alt="To'lov cheki">`; },
  ok: async (e, b) => { if (await ask("Pul kartangizga tushganini tekshirdingizmi? Obuna uzaytiriladi.")) { const p = await api(`a/payments/${b.dataset.id}`, { ok: true }); toast(`Obuna ${dmy(p.until)} gacha uzaydi`); await nav.refresh(); } },
  no: async (e, b) => { if (await ask("To'lov rad etilsinmi? O'qituvchiga xabar boradi.")) { await api(`a/payments/${b.dataset.id}`, { ok: false }); await nav.refresh(); } },
});

export const adminViews = {
  login: (me, _, nav) => ({
    body: html`<div class="login"><div><img src="/admin/owl.svg" alt=""><h1>Boshqaruv paneli</h1><p class="soft">Botlar, obunalar va to'lovlar.</p></div>
      <form data-act="login"><label class="f">Login<input name="l" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="30"></label>
        <label class="f">Parol<input name="p" type="password" autocomplete="current-password" required maxlength="100"></label>
        <label class="check"><input type="checkbox" data-change="eye">Parolni ko'rsatish</label><p class="err" role="alert"></p><button class="btn wide">Kirish</button></form></div>`,
    on: {
      eye: (e, c) => { $('[name=p]').type = c.checked ? 'text' : 'password'; },
      async login(e, f) {
        $('.err').textContent = '';
        try { await api('a/login', { login: f.l.value.trim(), password: f.p.value }); } catch (x) { $('.err').textContent = x.message; return; }
        await nav.reload();
      },
    },
  }),
  async home(me, _, nav) {
    const d = await api('a/home'), b = d.bots, live = b.filter((x) => !x.lock), paying = b.filter((x) => x.state === 'active' || (x.state === 'late' && x.paid));
    const [prev, now] = d.money.slice(-2), mb = d.disk / 1048576;
    const soon = b.filter((x) => x.left !== null && x.status !== 'paused' && x.left <= 5).sort((x, y) => x.left - y.left);
    const busy = live.filter((x) => x.days), asleep = live.filter((x) => x.mood === 'gone').sort((x, y) => (y.quiet ?? 999) - (x.quiet ?? 999));
    const fix = b.filter((x) => x.problem), cold = b.filter((x) => !x.home && !x.lock && !x.problem && (!x.entered || !x.has_group) && Date.now() - new Date(x.created_at) > 864e5);
    const todo = [!d.setup.price && "oylik narx", !d.setup.card && "karta raqami", !d.setup.ai && "sun'iy intellekt kaliti"].filter(Boolean);
    return {
      body: html`<header class="sheet"><h1>Dashboard</h1><p class="soft">${dmy(isoDate())}, ${live.length} ta bot ishlayapti</p></header>
        ${todo.length > 0 && html`<div class="card plan"><p><b>Sozlab qo'ying:</b> ${todo.join(', ')}.</p><button class="btn alt small" data-act="setup">Sozlash</button></div>`}
        ${d.pending.length > 0 && html`<h2 style="margin-top:0">Tasdiqlashingiz kerak</h2>${d.pending.map(payRow)}`}
        <div class="card"><p class="soft">Shu oyda tushgan pul</p><p class="big">${som(now.sum)}</p><p class="soft">${prev.sum ? `o'tgan oyda ${som(prev.sum)}` : `o'tgan oyda to'lov bo'lmagan`}</p>${chart('m', d.money.map((x) => [x.month, x.sum]), month, som, brief)}</div>
        <div class="kpis"><div><b>${b.length}</b><span class="soft">bot, ${paying.length} tasi pullik</span></div><div><b>${brief(paying.reduce((a, x) => a + x.price, 0))}</b><span class="soft">kutilayotgan oylik tushum, so'm</span></div>
          <div><b>${busy.length}/${live.length}</b><span class="soft">o'qituvchi 7 kunda ishlatdi</span></div><div><b>${sp(b.reduce((a, x) => a + x.parents, 0))}</b><span class="soft">ota-ona botlarga ulangan</span></div></div>
        ${fix.length > 0 && html`<h2>Tuzatish kerak</h2><div class="list">${fix.map((x) => html`<button class="row" data-act="bot" data-id="${x.id}"><span class="grow"><b>${x.name}</b><span class="soft">${x.problem}</span></span><span class="tag no">nosoz</span></button>`)}</div>`}
        ${soon.length > 0 && html`<h2>Obunasi tugayotganlar</h2><div class="list">${soon.map(botRow)}</div>`}
        ${asleep.length > 0 && html`<h2>Kirmay qo'ygan o'qituvchilar</h2><p class="soft" style="margin-bottom:8px">Obunani uzaytirmasligi mumkin, bog'lanib ko'ring.</p><div class="list">${asleep.map((x) => html`<button class="row" data-act="bot" data-id="${x.id}"><span class="grow"><b>${x.name}</b><span class="soft">${seenText(x)}${x.phone ? `, ${x.phone}` : ''}</span></span>${mood(x)}</button>`)}</div>`}
        ${cold.length > 0 && html`<h2>Hali ishga tushmagan</h2><div class="list">${cold.map((x) => html`<button class="row" data-act="bot" data-id="${x.id}"><span class="grow"><b>${x.name}</b><span class="soft">${!x.entered ? "o'qituvchi hali kirmagan" : 'guruh ulanmagan'}${x.phone ? `, ${x.phone}` : ''}</span></span><span class="tag warn">yordam bering</span></button>`)}</div>`}
        <h2>O'qituvchisi ishlagan botlar, 14 kun</h2><div class="card">${chart('w', d.days.map((x) => [x.date, x.n]), (x) => dmy(x).slice(0, 5), (n) => `${sp(n)} ta bot`)}</div>
        <h2>Baza xotirasi</h2><div class="card"><p>${mb.toFixed(0)} MB / 500 MB</p>${bar(mb / 5)}<p class="soft" style="margin-top:8px">${mb > 400 ? "To'lib qolyapti. Supabase tarifini oshiring." : "Bepul tarif chegarasi 500 MB. Eski rasmlar o'zi tozalanadi."}</p></div>
        <h2>So'nggi voqealar</h2>${d.events.length ? html`<div class="list">${d.events.map((x) => html`<div class="row"><span class="grow"><b>${x.text}</b><span class="soft">${[x.name, `${day(x.created_at)} ${hm(x.created_at)}`].filter(Boolean).join(', ')}</span></span></div>`)}</div>` : empty("Bot ochilsa yoki to'lov kelsa, shu yerda ko'rinadi.")}`,
      on: { col, bot: (e, x) => nav.go('bot', { id: x.dataset.id }), setup: () => nav.tab('settings'), ...payActs(nav) },
    };
  },

  async bots(me, _, nav) {
    const l = await api('a/bots'); let q = '', f = 'all';
    const groups = { all: ['Hammasi', () => true], good: ['Ishlayapti', (b) => !b.lock && !b.problem], quiet: ['Faol emas', (b) => !b.lock && b.mood !== 'live'], due: ["To'lov kerak", (b) => ['late', 'unpaid'].includes(b.state)], bad: ["To'xtagan yoki nosoz", (b) => b.lock || b.problem] };
    const draw = () => {
      const x = l.filter((b) => groups[f][1](b) && `${b.name} ${b.school} ${b.parent_username} ${b.teacher_username}`.toLowerCase().includes(q));
      $('#out').innerHTML = html`${x.length ? html`<div class="list">${x.map(botRow)}</div>` : html`<div class="card soft">Bunday bot topilmadi.</div>`}`;
    };
    return {
      body: html`<header class="sheet"><h1>Bot control</h1><p class="soft">${l.length} ta bot</p></header><button class="btn wide" data-act="new">Yangi bot qo'shish</button>
        <div data-input="find" style="margin-top:12px"><input type="search" placeholder="O'qituvchi, maktab yoki bot nomi" aria-label="Qidirish"></div>
        <div class="chips" style="margin-top:12px">${Object.entries(groups).map(([k, [t, fn]]) => html`<button class="chip" data-act="filter" data-k="${k}" aria-pressed="${k === f}">${t} ${l.filter(fn).length}</button>`)}</div><div id="out"></div>
        <button class="btn alt wide" style="margin-top:16px" data-act="announce">Hamma o'qituvchilarga xabar</button>`,
      ready: draw,
      on: {
        new: () => nav.go('botNew'), bot: (e, b) => nav.go('bot', { id: b.dataset.id }), announce: () => nav.go('announce'),
        find: (e) => { q = e.target.value.trim().toLowerCase(); draw(); },
        filter: (e, b) => { f = b.dataset.k; $$('.chip').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); },
      },
    };
  },

  async botNew(me, _, nav) {
    const s = await api('a/settings');
    return {
      body: html`<header class="sheet"><h1>Yangi bot qo'shish</h1><p class="soft">Ma'lumotlarni kiriting, qolganini tizim o'zi sozlaydi.</p></header>
        <form data-act="save"><div class="card"><h3>O'qituvchi</h3>${botFields({})}<label class="f">Sinfi<input name="class_name" required maxlength="40" placeholder="4-A sinf" autocomplete="off"></label></div>
          <div class="card"><h3>Botlar</h3><ol class="step soft"><li>Telegram'da @BotFather ni oching, /newbot yozing.</li><li>Ikkita bot oching: biri o'qituvchi, biri ota-onalar uchun.</li><li>Ikkalasining tokenini shu yerga qo'ying.</li></ol>
            <button type="button" class="btn alt small" style="margin-top:6px" data-act="father">BotFather'ni ochish</button>
            <label class="f">O'qituvchi botining tokeni<input name="teacher_token" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="1234567890:AA…"></label>
            <label class="f">Ota-onalar botining tokeni (sinf guruhi uchun)<input name="parent_token" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="1234567890:AA…"></label></div>
          <div class="card"><h3>Obuna</h3><div class="two"><label class="f">Oylik narx, so'm<input name="price" required inputmode="numeric" pattern="[0-9]+" value="${s.price}"></label><label class="f">Sinov, kun<input name="trial" required inputmode="numeric" pattern="[0-9]+" value="${s.trial_days}"></label></div>
            <p class="soft" style="margin-top:8px">Narx 0 bo'lsa, bot muddatsiz bepul ishlaydi.</p>${moreFields({})}</div>
          <button class="btn wide">Botni yaratish</button></form>`,
      on: {
        father: () => (tgApp?.initData ? tgApp.openTelegramLink('https://t.me/BotFather') : window.open('https://t.me/BotFather')),
        save: async (e, f) => { const b = $('button:not([type])', f); b.textContent = 'Tayyorlanmoqda…'; try { ready(await api('a/bots', val(f)), nav); } finally { b.textContent = 'Botni yaratish'; } },
      },
    };
  },

  async bot(me, { id }, nav) {
    const b = await api(`a/bots/${id}`), act = (p, body = {}) => api(`a/bots/${id}/${p}`, body);
    return {
      body: html`<header class="sheet"><h1>${b.name}</h1><p class="soft">${[b.school, b.class_name].filter(Boolean).join(', ')}</p></header>
        ${b.problem && html`<div class="note no" style="margin-bottom:12px">${b.problem}</div>`}
        <div class="card"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:12px"><h3>Obuna</h3>${tag(b)}</div><dl class="facts"><dt>Narx</dt><dd>${b.price ? `${som(b.price)} / oy` : 'bepul'}</dd><dt>Tugash sanasi</dt><dd>${b.paid_until ? `${dmy(b.paid_until)} (${leftText(b)})` : 'muddatsiz'}</dd></dl>
          ${b.price > 0 && html`<button class="btn wide" style="margin-top:14px" data-act="pay">To'lov kiritish</button>`}</div>
        <div class="card"><div style="display:flex;justify-content:space-between;gap:10px"><h3>O'qituvchi faolligi, 30 kun</h3>${mood(b)}</div><p class="soft" style="margin-bottom:8px">${seenText(b)}</p>${chart('v', b.visits.map((x) => [x.date, x.n]), (x) => dmy(x).slice(0, 5), (n) => (n ? `${n} marta kirgan` : 'kirmagan'))}</div>
        <div class="kpis"><div><b>${b.visits.filter((x) => x.n).length}</b><span class="soft">kun ishlatgan, 30 kundan</span></div><div><b>${b.totals.assignments}</b><span class="soft">topshiriq tuzgan</span></div><div><b>${b.parents_now}/${b.parents}</b><span class="soft">ota-ona 7 kunda kirgan</span></div><div><b>${b.totals.teachers}</b><span class="soft">o'qituvchi hisobi</span></div></div>
        <div class="card"><h3 style="margin-bottom:10px">Holati</h3><dl class="facts"><dt>O'qituvchi boti</dt><dd>@${b.teacher_username}</dd><dt>Ota-onalar boti</dt><dd>@${b.parent_username}</dd><dt>Login</dt><dd>${b.login || '–'}</dd><dt>O'qituvchi</dt><dd>${b.entered ? 'kirgan' : 'hali kirmagan'}</dd><dt>Sinf guruhi</dt><dd>${b.has_group ? 'ulangan' : 'ulanmagan'}</dd><dt>Sinf hajmi</dt><dd>${b.pupils} o'quvchi</dd><dt>Ochilgan</dt><dd>${dmy(isoDate(b.created_at))}</dd>${b.phone && html`<dt>Telefon</dt><dd>${b.phone}</dd>`}</dl>
          ${b.note && html`<p class="note">${b.note}</p>`}<div id="health"></div>
          <div class="btns"><button class="btn alt small" data-act="check">Ishlashini tekshirish</button><button class="btn alt small" data-act="install">Qayta o'rnatish</button></div></div>
        <div class="list"><button class="row" data-act="msg"><span class="grow"><b>Xabar yozish</b><span class="soft">O'qituvchining bot chatiga boradi</span></span></button>
          <button class="row" data-act="edit"><span class="grow"><b>Ma'lumotlarni o'zgartirish</b><span class="soft">Ism, maktab, narx, muddat</span></span></button>
          <button class="row" data-act="token"><span class="grow"><b>Tokenni almashtirish</b><span class="soft">BotFather'da token yangilangan bo'lsa</span></span></button>
          <button class="row" data-act="pass"><span class="grow"><b>Yangi parol berish</b><span class="soft">O'qituvchi parolini unutgan bo'lsa</span></span></button></div>
        <h2>Nimalarni ishlatadi, 30 kun</h2>${usage(b.used)}
        ${b.payments.length > 0 && html`<h2>To'lovlar</h2><div class="list">${b.payments.map((p) => html`<div class="row"><span class="grow"><b>${som(p.amount)}</b><span class="soft">${p.months} oy, ${p.method}, ${day(p.created_at)}</span></span><span class="tag ${PAY[p.status][0]}">${PAY[p.status][1]}</span></div>`)}</div>`}
        <div class="btns" style="margin-top:20px"><button class="btn ${b.status === 'paused' ? '' : 'alt'}" data-act="power">${b.status === 'paused' ? 'Botni yoqish' : "Botni to'xtatish"}</button>${!b.home && html`<button class="btn bad" data-act="del">O'chirish</button>`}</div>`,
      on: {
        pay: () => nav.go('payNew', { bot: b.id }), msg: () => nav.go('announce', { id: b.id, name: b.name }), edit: () => nav.go('botEdit', { b }), token: () => nav.go('botToken', { b }), del: () => nav.go('botDelete', { b }),
        check: async () => { const r = await act('check'); $('#health').innerHTML = html`${r.map((x) => html`<p class="note ${x.ok ? 'ok' : 'no'}">${x.who}: ${x.text}</p>`)}`; },
        install: async () => { const r = await act('install'); toast(r.problem || "Qayta o'rnatildi"); await nav.refresh(); },
        pass: async () => { if (await ask('Eski parol ishlamay qoladi. Yangi parol yaratilsinmi?')) ready(await act('password'), nav); },
        power: async () => { const on = b.status === 'paused'; if (on || await ask("Bot to'xtatilsinmi? O'qituvchi va ota-onalar kira olmaydi, ma'lumotlar saqlanadi.")) { await act('status', { on }); toast(on ? 'Bot yoqildi' : "Bot to'xtatildi"); await nav.refresh(); } },
      },
    };
  },
  botEdit: (me, { b }, nav) => ({
    body: html`<header class="sheet"><h1>Ma'lumotlarni o'zgartirish</h1><p class="soft">${b.name}</p></header><form class="card" data-act="save">${botFields(b)}
      <div class="two"><label class="f">Oylik narx, so'm<input name="price" required inputmode="numeric" pattern="[0-9]+" value="${b.price}"></label><label class="f">Obuna tugashi<input type="date" name="paid_until" value="${b.paid_until}"></label></div>
      <p class="soft" style="margin-top:8px">Narx 0 bo'lsa, bot muddatsiz bepul ishlaydi.</p>${moreFields(b)}<button class="btn wide">Saqlash</button></form>`,
    on: { save: async (e, f) => { await api(`a/bots/${b.id}`, val(f)); toast('Saqlandi'); await nav.back(); } },
  }),
  botToken: (me, { b }, nav) => ({
    body: html`<header class="sheet"><h1>Tokenni almashtirish</h1><p class="soft">${b.name}</p></header>${[['teacher', "O'qituvchi boti", b.teacher_username], ['parent', 'Ota-onalar boti', b.parent_username]].map(([k, t, u]) => html`<form class="card" data-act="save" data-k="${k}"><h3>${t}</h3><p class="soft">Hozir: @${u}</p><label class="f">Yangi token<input name="token" required autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="btn wide">Almashtirish</button></form>`)}`,
    on: { save: async (e, f) => { const r = await api(`a/bots/${b.id}/token`, { kind: f.dataset.k, token: f.token.value }); toast(r.problem || `@${r.username} ulandi`); await nav.back(); } },
  }),
  botDelete: (me, { b }, nav) => ({
    body: html`<header class="sheet"><h1>Botni o'chirish</h1><p class="soft">${b.name}</p></header><form class="card" data-act="save"><p><b>${b.pupils} o'quvchi, hamma topshiriq, baho va to'lovlar butunlay o'chadi.</b> Qaytarib bo'lmaydi. Vaqtincha yopish uchun «Botni to'xtatish» yetarli.</p>
      <label class="f">Tasdiqlash uchun o'qituvchi ismini yozing: ${b.name}<input name="name" required autocomplete="off"></label><button class="btn bad wide">Butunlay o'chirish</button></form>`,
    on: { save: async (e, f) => { await api(`a/bots/${b.id}/delete`, { name: f.elements.name.value }); toast("Bot o'chirildi"); nav.tab('bots'); } },
  }),
  announce: (me, { id, name }, nav) => ({
    body: html`<header class="sheet"><h1>Xabar yozish</h1><p class="soft">${id ? name : "Hamma o'qituvchilarga, o'z botlari orqali"}</p></header><form class="card" data-act="save"><label class="f" style="margin-top:0">Matn<textarea name="text" required maxlength="2000" style="min-height:160px"></textarea></label><button class="btn wide">Yuborish</button></form>`,
    on: { save: async (e, f) => {
      if (!(await ask(id ? 'Xabar yuborilsinmi?' : "Xabar hamma o'qituvchilarga yuborilsinmi?"))) return;
      const r = await api(id ? `a/bots/${id}/message` : 'a/announce', { text: f.text.value }); toast(id ? 'Yuborildi' : `${r.sent} ta o'qituvchiga yetdi${r.sent < r.total ? `. ${r.total - r.sent} tasi hali botga kirmagan` : ''}`); await nav.back();
    } },
  }),

  async stats(me, { d = 7 }, nav) {
    const s = await api(`a/stats/${d}`), k = s.kpi, all = s.bots.length, lab = (x) => dmy(x).slice(0, 5), diff = k.busy - k.busy_before;
    return {
      body: html`<header class="sheet"><h1>Statistika</h1><p class="soft">O'qituvchilar va botlar</p></header><div class="chips">${[7, 14, 30].map((n) => html`<button class="chip" data-act="range" data-d="${n}" aria-pressed="${n === Number(d)}">${n} kun</button>`)}</div>
        <div class="kpis"><div><b>${k.busy}/${all}</b><span class="soft">o'qituvchi faol${diff !== 0 && html`<br>oldingi davrdan ${Math.abs(diff)} ta ${diff > 0 ? "ko'p" : 'kam'}`}</span></div><div><b>${k.tried ? `${Math.round(k.bought / k.tried * 100)}%` : '–'}</b><span class="soft">${k.tried ? `sinovdan keyin sotib oldi (${k.bought}/${k.tried})` : 'sinovni tugatgan bot hali yo\'q'}</span></div>
          <div><b>${k.fresh}</b><span class="soft">yangi bot ochildi</span></div><div><b>${k.stopped}</b><span class="soft">bot hozir to'xtagan</span></div>
          <div><b>${brief(k.money)}</b><span class="soft">tushum, so'm</span></div><div><b>${sp(k.parents_now)}/${sp(k.parents)}</b><span class="soft">ota-ona botga kirdi</span></div></div>
        <h2>O'qituvchisi ishlagan botlar</h2><div class="card">${chart('w', s.days.map((x) => [x.date, x.n]), lab, (n) => `${sp(n)} ta bot`)}</div>
        <h2>O'qituvchilar faolligi</h2><div class="list">${s.bots.map((b) => html`<button class="row" data-act="bot" data-id="${b.id}"><span class="grow"><b>${b.name}</b><span class="soft">${d} kundan ${b.days} kun ishlatgan, ${b.assignments} topshiriq</span>${b.quiet !== 0 && html`<span class="soft">${seenText(b)}</span>`}${bar(b.days / d * 100)}</span>${b.lock ? html`<span class="tag no">to'xtagan</span>` : mood(b)}</button>`)}</div>
        <h2>Botlar qayergacha yetgan</h2><div class="list">${s.funnel.map(([t, n]) => html`<div class="row"><span class="grow"><b>${t}</b>${bar(all ? n / all * 100 : 0)}</span><span class="sum">${n}</span></div>`)}</div>
        <h2>Qaysi funksiyalar ishlatiladi</h2>${usage(s.used, true)}`,
      on: { col, range: (e, b) => nav.replace('stats', { d: b.dataset.d }), bot: (e, b) => nav.go('bot', { id: b.dataset.id }) },
    };
  },

  async pay(me, _, nav) {
    const d = await api('a/payments'), wait = d.list.filter((p) => p.status === 'pending'), done = d.list.filter((p) => p.status !== 'pending');
    const next = d.bots.filter((b) => b.paid_until).sort((a, b) => a.left - b.left), debt = next.filter((b) => b.left < 0);
    return {
      body: html`<header class="sheet"><h1>To'lovlar</h1><p class="soft">Shu oyda ${som(d.money.at(-1).sum)}, ${d.money.at(-1).n} ta to'lov</p></header>
        ${wait.length > 0 && html`<h2 style="margin-top:0">Tasdiqlashingiz kerak</h2>${wait.map(payRow)}`}
        <button class="btn wide" data-act="new">To'lov kiritish</button>
        <div class="kpis" style="margin-top:12px"><div><b>${brief(d.bots.filter((b) => b.state !== 'paused').reduce((a, b) => a + b.price, 0))}</b><span class="soft">hamma bir oyga to'lasa, so'm</span></div><div><b>${debt.length}</b><span class="soft">bot muddati o'tgan</span></div></div>
        <h2>Oylar bo'yicha</h2><div class="card">${chart('m', d.money.map((x) => [x.month, x.sum]), month, som, brief)}</div>
        <h2>Obunalar</h2>${next.length ? html`<div class="list">${next.map((b) => html`<button class="row" data-act="bot" data-id="${b.id}"><span class="grow"><b>${b.name}</b><span class="soft">${som(b.price)} / oy</span><span class="soft">${dmy(b.paid_until)}, ${leftText(b)}</span></span>${tag(b)}</button>`)}</div>` : empty("Pullik bot ochilgach, obunalar shu yerda ko'rinadi.")}
        ${done.length > 0 && html`<h2>Tarix</h2><div class="list">${done.map((p) => html`<button class="row" data-act="bot" data-id="${p.bot_id}"><span class="grow"><b>${p.name}</b><span class="soft">${p.months} oy, ${p.method}, ${day(p.created_at)}${p.note ? `. ${p.note}` : ''}</span></span><span class="sum">${p.status === 'paid' ? som(p.amount) : html`<span class="tag no">rad etilgan</span>`}</span></button>`)}</div>`}`,
      on: { col, new: () => nav.go('payNew'), bot: (e, b) => nav.go('bot', { id: b.dataset.id }), ...payActs(nav) },
    };
  },
  async payNew(me, { bot }, nav) {
    const l = (await api('a/bots')).filter((b) => b.price > 0);
    if (!l.length) return { body: html`<header class="sheet"><h1>To'lov kiritish</h1></header>${empty("Pullik bot hali yo'q. Bot sahifasida oylik narx qo'ying.")}` };
    const sync = () => { const f = $('form'), b = l.find((x) => x.id === Number(f.bot.value)); f.amount.value = b.price * f.months.value; };
    return {
      body: html`<header class="sheet"><h1>To'lov kiritish</h1><p class="soft">Naqd yoki kartaga olgan pulingizni yozib, obunani uzaytirasiz.</p></header><form class="card" data-act="save">
        <label class="f" style="margin-top:0">Kimdan<select name="bot" data-change="sync">${l.map((b) => html`<option value="${b.id}" ${b.id === bot && 'selected'}>${b.name}</option>`)}</select></label>
        <div class="two"><label class="f">Necha oyga<select name="months" data-change="sync">${[1, 2, 3, 6, 12].map((n) => html`<option value="${n}">${n} oy</option>`)}</select></label><label class="f">Qanday<select name="method">${[['karta', 'Karta'], ['naqd', 'Naqd'], ['click', 'Click'], ['payme', 'Payme']].map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select></label></div>
        <label class="f">Summa, so'm<input name="amount" required inputmode="numeric" pattern="[0-9]+"></label><label class="f">Izoh (ixtiyoriy)<input name="note" maxlength="200"></label><button class="btn wide">Saqlash va uzaytirish</button></form>`,
      ready: sync,
      on: { sync, save: async (e, f) => { const r = await api('a/payments', val(f)); toast(`Obuna ${dmy(r.until)} gacha uzaydi`); await nav.back(); } },
    };
  },

  async settings(me, _, nav) {
    const s = await api('a/settings');
    return {
      body: html`<header class="sheet"><h1>Sozlamalar</h1></header><form data-act="save"><div class="card"><h3>Obuna shartlari</h3><label class="f">Yangi botlar uchun oylik narx, so'm<input name="price" required inputmode="numeric" pattern="[0-9]+" value="${s.price}"></label>
          <div class="two"><label class="f">Bepul sinov, kun<input name="trial_days" required inputmode="numeric" pattern="[0-9]+" value="${s.trial_days}"></label><label class="f">Muddatdan keyin, kun<input name="grace_days" required inputmode="numeric" pattern="[0-9]+" value="${s.grace_days}"></label></div>
          <label class="check"><input type="checkbox" name="auto_block" ${s.auto_block && 'checked'}><span>To'lanmagan botni o'zi to'xtatsin<br><span class="soft">Muddat tugab, yuqoridagi qo'shimcha kunlar ham o'tsa. Ma'lumotlar o'chmaydi.</span></span></label></div>
        <div class="card"><h3>To'lov ma'lumotlari</h3><p class="soft">O'qituvchi ilovasining «Obuna» bo'limida ko'rinadi.</p><label class="f">Karta raqami<input name="card" maxlength="40" inputmode="numeric" value="${s.card}" placeholder="8600 0000 0000 0000" autocomplete="off"></label><label class="f">Karta egasi<input name="holder" maxlength="60" value="${s.holder}" autocomplete="off"></label><label class="f">Sizning Telegram manzilingiz<input name="support" maxlength="40" value="${s.support && `@${s.support}`}" placeholder="@ism" autocapitalize="none" autocomplete="off"></label></div>
        <button class="btn wide">Saqlash</button></form>
        <h2>Sun'iy intellekt (Gemini)</h2><form class="card" data-act="key"><p>${s.ai ? 'Kalit ulangan. Hamma yangi botlar shundan foydalanadi.' : "Kalit ulanmagan. Kalitsiz botlarda savolni o'qituvchi tuzadi va yozma ishlarni o'zi tekshiradi."}</p><p class="soft">Kalitni aistudio.google.com saytida «Get API key» orqali olasiz. Botlar ko'paysa, unda to'lovni yoqing: bepul limit hammaga yetmaydi.</p>
          <label class="f">${s.ai ? 'Yangi kalit' : 'Kalit'}<input name="k" type="password" autocomplete="off" required></label><button class="btn wide">Tekshirish va ulash</button>${s.ai && html`<button type="button" class="btn bad wide" style="margin-top:8px" data-act="nokey">Kalitni o'chirish</button>`}</form>
        <h2>Panelga kirish</h2><form class="card" data-act="access"><label class="f" style="margin-top:0">Login<input name="login" required minlength="3" maxlength="30" value="${me.login}" autocapitalize="none" autocomplete="username" spellcheck="false"></label>
          <label class="f">Hozirgi parol<input name="old" type="password" required autocomplete="current-password"></label><label class="f">Yangi parol, kamida 8 ta belgi<input name="next" type="password" minlength="8" maxlength="100" autocomplete="new-password"></label>
          <label class="f">Yangi parol yana bir marta<input name="again" type="password" autocomplete="new-password"></label><p class="soft" style="margin-top:8px">Faqat loginni o'zgartirsangiz, yangi parolni bo'sh qoldiring. Parol almashsa, boshqa qurilmalardagi akkauntlar chiqariladi.</p><button class="btn wide">O'zgartirish</button></form>
        <button class="btn bad wide" data-act="out">Paneldan chiqish</button>`,
      on: {
        save: async (e, f) => { await api('a/settings', { ...val(f), auto_block: f.auto_block.checked }); toast('Saqlandi'); await nav.refresh(); },
        key: async (e, f) => { await api('a/ai-key', { key: f.k.value }); toast('Kalit ulandi'); await nav.refresh(); },
        access: async (e, f) => {
          const v = Object.fromEntries(new FormData(f));
          if (v.next !== v.again) throw new Error('Yangi parollar bir xil emas');
          await api('a/access', { login: v.login.trim(), old: v.old, next: v.next }); toast("Kirish ma'lumotlari o'zgardi"); await nav.me(); await nav.refresh();
        },
        out: async () => { if (await ask("Paneldan chiqasizmi? Qayta kirguncha to'lov xabarlari kelmaydi.")) { await api('a/logout', {}); await nav.login(); } },
        nokey: async () => { if (await ask("Kalit o'chirilsinmi? Botlarda sun'iy intellekt to'xtaydi.")) { await api('a/ai-key', { key: '' }); await nav.refresh(); } },
      },
    };
  },
};
