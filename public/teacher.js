import { html, api, $, $$, toast, shrink, day, hm, isoDate, mark, bar, photoUrl, ask, tgApp } from './ui.js';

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

export const teacherViews = {
  async today(me, _, nav) {
    const d = await api('t/home');
    return {
      body: html`<header class="sheet"><h1>${me.class_name}</h1><p class="soft">${d.students} o'quvchi · ${me.group ? `guruh: ${me.group}` : 'guruh ulanmagan'}</p></header>
        ${!me.group && html`<div class="card note warn" style="margin-top:16px"><b>Botni sinf guruhiga qo'shing.</b> Shundan keyin topshiriqlar guruhga chiqadi va ota-onalar ro'yxatdan o'tadi.
          <button class="btn wide" style="margin-top:10px" data-act="group">Guruhga qo'shish</button></div>`}
        <button class="btn wide" style="margin-top:16px" data-act="new">Yangi topshiriq</button>
        ${d.pending.length > 0 && html`<h2>Yangi so'rovlar</h2><div class="list">${d.pending.map((p) => html`<div class="row"><span class="grow"><b>${p.name}</b><span class="soft">ota-ona: ${p.parent}</span></span>
          <button class="btn bad small" data-act="reject" data-id="${p.id}">Rad etish</button><button class="btn small" data-act="approve" data-id="${p.id}">Qabul</button></div>`)}</div>`}
        ${d.review.length > 0 && html`<h2>Tekshirishingiz kerak</h2><div class="list">${d.review.map((r) => html`<button class="row" data-act="review" data-id="${r.id}"><span class="grow"><b>${r.name}</b><span class="soft">${r.subject}: ${r.topic}</span></span><span class="tag warn">tekshirish</span></button>`)}</div>`}
        <h2>Faol topshiriqlar</h2>
        ${d.today.length ? html`<div class="list">${d.today.map((a) => html`<button class="row" data-act="open" data-id="${a.id}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic} · ${day(a.due_at)} ${hm(a.due_at)} gacha</span>${bar(d.students ? a.n * 100 / d.students : 0)}</span><span class="tag">${a.n}/${d.students}</span></button>`)}</div>` : html`<div class="card soft">Bugun faol topshiriq yo'q.</div>`}
        ${d.hard.length > 0 && html`<h2>Sinf qiynalgan mavzular (7 kun)</h2><div class="card">${d.hard.map((h) => html`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:8px"><span>${h.skill} <span class="soft">${h.subject}</span></span><b>${h.pct}%</b></div>${bar(h.pct)}</div>`)}</div>`}
        <div class="btns"><button class="btn alt" data-act="announce">E'lon yuborish</button><button class="btn alt" data-act="report">Hisobot</button></div>`,
      on: {
        group: () => tgApp.openTelegramLink(`https://t.me/ustozdastyorbot?startgroup=sinf`),
        new: () => nav.go('edit'),
        open: (e, b) => nav.go('assignment', { id: b.dataset.id }),
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        approve: async (e, b) => { await api(`t/student/${b.dataset.id}`, { action: 'approve' }); toast('Qabul qilindi'); await nav.refresh(); },
        reject: async (e, b) => { if (await ask("So'rov rad etilsinmi?")) { await api(`t/student/${b.dataset.id}`, { action: 'remove' }); await nav.refresh(); } },
        announce: () => nav.go('announce'),
        report: async () => { await api('t/report', {}); toast('Hisobot bot chatiga yuborildi'); },
      },
    };
  },

  async assignments(me, _, nav) {
    const l = await api('t/assignments');
    return {
      body: html`<header class="sheet"><h1>Topshiriqlar</h1><p class="soft">Oldindan tuzib qo'ysangiz, vaqti kelganda o'zi chiqadi.</p></header>
        <button class="btn wide" style="margin:16px 0" data-act="new">Yangi topshiriq</button>
        ${l.length ? html`<div class="list">${l.map((a) => html`<button class="row" data-act="open" data-id="${a.id}" data-st="${a.status}"><span class="grow"><b>${a.subject}</b><span class="soft">${a.topic}${a.publish_at && ` · ${day(a.publish_at)} ${hm(a.publish_at)}`}</span></span><span class="tag ${STATUS[a.status][1]}">${a.status === 'published' ? `${a.n} ta ish` : STATUS[a.status][0]}</span></button>`)}</div>` : html`<div class="card soft">Hali topshiriq yo'q. Birinchisini tuzing.</div>`}`,
      on: { new: () => nav.go('edit'), open: (e, b) => nav.go(b.dataset.st === 'published' ? 'assignment' : 'edit', { id: b.dataset.id }) },
    };
  },

  async assignment(me, { id }, nav) {
    const a = await api(`t/a/${id}`);
    return {
      body: html`<header class="sheet"><p class="soft">${a.subject}</p><h1>${a.topic}</h1><p class="soft">Muddat: ${day(a.due_at)}, ${hm(a.due_at)}</p></header>
        <h2>O'quvchilar</h2>${a.students.length ? html`<div class="list">${a.students.map((s) => workRow(s))}</div>` : html`<div class="card soft">Hali o'quvchi qabul qilinmagan.</div>`}
        <h2>Savollar</h2>${a.questions.map((q, i) => html`<div class="card"><div style="display:flex;justify-content:space-between"><span class="soft">${i + 1}. ${TYPES[q.type]}</span>${q.pct !== null && html`<span class="tag ${q.pct >= 70 ? 'ok' : 'no'}">${q.pct}%</span>`}</div><p class="q">${q.text}</p>${q.answer && html`<p class="soft">Javob: ${q.answer}</p>`}</div>`)}
        <h2>Muddatni uzaytirish</h2><form class="card" data-act="due"><div class="two"><input type="date" name="d" value="${isoDate(a.due_at)}" aria-label="Sana"><input type="time" name="t" value="${hm(a.due_at)}" aria-label="Vaqt"></div><button class="btn alt wide" style="margin-top:10px">Saqlash</button></form>
        <div class="btns"><button class="btn alt" data-act="copy">Nusxa olish</button><button class="btn bad" data-act="del">O'chirish</button></div>`,
      on: {
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        due: async (e, f) => { await api(`t/a/${id}/due`, { due_date: f.d.value, due_time: f.t.value }); toast('Muddat yangilandi'); await nav.refresh(); },
        copy: () => nav.go('edit', { copy: id }),
        del: async () => { if (await ask("Topshiriq va unga topshirilgan barcha ishlar o'chadi. Davom etasizmi?")) { await api(`t/a/${id}/delete`, {}); nav.back(); } },
      },
    };
  },

  async edit(me, { id, copy }, nav) {
    const src = id || copy ? await api(`t/a/${id || copy}`) : null;
    const now = hm(new Date()), tomorrow = isoDate(Date.now() + 864e5), date = now < me.publish_time ? isoDate() : tomorrow;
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
      body: html`<header class="sheet"><p class="soft">${s.subject}: ${s.topic}</p><h1>${s.name}</h1></header>
        <form data-act="save" style="margin-top:16px">${s.answers.map((a, i) => html`<div class="card" data-id="${a.id}"><p class="soft">${i + 1}. ${TYPES[a.type]}</p><p class="q"><b>${a.text}</b></p>
          <div class="note">${a.given || (a.photo ? 'Rasm yuborilgan' : 'Javob yozilmagan')}</div>${a.photo && html`<div data-ph="${a.id}"></div>`}
          ${a.answer && html`<p class="soft" style="margin-top:8px">${a.type === 'open' ? 'Namuna' : "To'g'ri javob"}: ${a.answer}</p>`}
          <label class="f">Ball (0–100%)<input type="number" data-s min="0" max="100" inputmode="numeric" required value="${a.score === null ? '' : Math.round(a.score * 100)}"></label>
          <label class="f">Izoh ${a.by_ai && "(sun'iy intellekt yozgan)"}<textarea data-c style="min-height:60px">${a.comment}</textarea></label></div>`)}
          <div class="card"><label class="f" style="margin-top:0">Baho<select name="g"><option value="">Ballga qarab avtomatik</option>${[5, 4, 3, 2].map((g) => html`<option value="${g}" ${s.teacher_grade === g && 'selected'}>${g}</option>`)}</select></label>
          <label class="f">Umumiy izoh<textarea name="c">${s.teacher_comment}</textarea></label></div>
          <button class="btn wide">Saqlash va ota-onaga yuborish</button></form>`,
      ready(root) {
        for (const a of s.answers.filter((x) => x.photo)) {
          photoUrl(a.id).then((u) => { const i = new Image(); i.className = 'photo'; i.alt = 'Daftar rasmi'; i.src = u; $(`[data-ph="${a.id}"]`, root)?.append(i); }).catch((e) => toast(e.message));
        }
      },
      on: {
        async save(e, f) {
          await api(`t/s/${id}`, { teacher_grade: f.g.value, teacher_comment: f.c.value, answers: $$('[data-id]', f).map((x) => ({ id: x.dataset.id, score: $('[data-s]', x).value === '' ? null : $('[data-s]', x).value / 100, comment: $('[data-c]', x).value })) });
          toast('Saqlandi, ota-onaga xabar yuborildi'); nav.back();
        },
      },
    };
  },

  async students(me, _, nav) {
    const l = await api('t/students');
    return {
      body: html`<header class="sheet"><h1>O'quvchilar</h1><p class="soft">${l.filter((s) => s.status === 'active').length} nafar</p></header>
        <button class="btn alt wide" style="margin:16px 0" data-act="csv">Baholar jurnalini olish</button>
        ${l.length ? html`<div class="list">${l.map((s) => html`<button class="row" data-act="open" data-id="${s.id}"><span class="grow"><b>${s.name}</b><span class="soft">${s.status === 'pending' ? 'tasdiqlash kutilmoqda' : `${s.n} ta ish${s.gaps ? ` · ${s.gaps} ta bo'shliq` : ''}`}</span></span>${s.avg !== null && html`<b>${s.avg.toFixed(1)}</b>`}</button>`)}</div>` : html`<div class="card soft">Ota-onalar guruhdagi tugma orqali ro'yxatdan o'tgach, shu yerda ko'rinadi.</div>`}`,
      on: {
        open: (e, b) => nav.go('student', { id: b.dataset.id }),
        csv: async () => { await api('t/export', {}); toast('Jurnal bot chatiga fayl qilib yuborildi'); },
      },
    };
  },

  async student(me, { id }, nav) {
    const s = await api(`t/student/${id}`);
    const act = async (b) => { await api(`t/student/${id}`, b); };
    return {
      body: html`<header class="sheet"><h1>${s.name}</h1><p class="soft">ota-ona: ${s.parent}</p></header>
        ${s.status === 'pending' && html`<button class="btn wide" style="margin-top:16px" data-act="ok">Sinfga qabul qilish</button>`}
        <h2>Bilimidagi bo'shliqlar</h2>${s.gaps.length ? html`<div class="list">${s.gaps.map((g) => html`<div class="row"><span class="grow"><b>${g.topic}</b><span class="soft">${g.subject} · ${g.n} marta mashq qilgan</span></span><span class="tag ${g.closed ? 'ok' : 'warn'}">${g.closed ? "o'zlashtirdi" : `${g.level}/3 bosqich`}</span></div>`)}</div>` : html`<div class="card soft">Hozircha bo'shliq aniqlanmagan.</div>`}
        <h2>Ishlari</h2>${s.works.length ? html`<div class="list">${s.works.map((w) => workRow(w))}</div>` : html`<div class="card soft">Hali topshiriq chiqmagan.</div>`}
        <h2>Ma'lumot</h2><form class="card" data-act="rename"><label class="f" style="margin-top:0">Ism-familiya<input name="n" value="${s.name}" maxlength="60"></label><button class="btn alt wide" style="margin-top:10px">Saqlash</button></form>
        <button class="btn bad wide" data-act="rm">Sinfdan chiqarish</button>`,
      on: {
        ok: async () => { await act({ action: 'approve' }); await nav.refresh(); },
        review: (e, b) => nav.go('review', { id: b.dataset.id }),
        rename: async (e, f) => { await act({ action: 'rename', name: f.n.value }); toast('Saqlandi'); await nav.refresh(); },
        rm: async () => { if (await ask(`${s.name} sinfdan chiqarilsinmi?`)) { await act({ action: 'remove' }); nav.back(); } },
      },
    };
  },

  announce: (me, _, nav) => ({
    body: html`<header class="sheet"><h1>E'lon yuborish</h1></header><form data-act="send"><label class="f">Matn<textarea name="t" required maxlength="3000" style="min-height:140px"></textarea></label>
      <label class="f">Kimga<select name="to"><option value="group">Sinf guruhiga</option><option value="parents">Har bir ota-onaga shaxsiy</option></select></label><button class="btn wide" style="margin-top:14px">Yuborish</button></form>`,
    on: { async send(e, f) { const r = await api('t/announce', { text: f.t.value, to: f.to.value }); toast(f.to.value === 'group' ? 'Guruhga yuborildi' : `${r.sent} ota-onaga yuborildi`); nav.back(); } },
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
          ${s.ai && html`<button type="button" class="btn bad wide" style="margin-top:8px" data-act="nokey">Kalitni o'chirish</button>`}</form>
        <h2>Ustozlar</h2><div class="card"><p class="soft">Havola bir marta ishlaydi. Uni ochgan odam barcha baholarni ko'ra oladi, faqat ishonchli kishiga yuboring.</p><button class="btn alt wide" style="margin-top:10px" data-act="invite">Yana bir ustoz uchun havola</button><p id="inv" class="q" style="user-select:all"></p></div>`,
      on: {
        save: async (e, f) => { await api('t/settings', { class_name: f.c.value, publish_time: f.p.value, due_time: f.d.value, subjects: f.s.value.split('\n') }); toast('Saqlandi'); await nav.me(); },
        key: async (e, f) => { await api('t/ai-key', { key: f.k.value }); toast('Kalit ulandi'); await nav.me(); await nav.refresh(); },
        nokey: async () => { if (await ask("Kalit o'chirilsinmi?")) { await api('t/ai-key', { key: '' }); await nav.me(); await nav.refresh(); } },
        invite: async () => { $('#inv').textContent = (await api('t/invite', {})).link; },
      },
    };
  },
};
