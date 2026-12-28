import { html, api, $, $$, toast, day, isoDate, empty, ask, tgApp, own } from './ui.js';
import { TEMPLATES, DOCS, AWARDS, drawCert, certJpg } from './cert.js';

const saved = { get: () => { try { return JSON.parse(localStorage.getItem(own('cert'))) || {}; } catch { return {}; } }, set: (v) => { try { localStorage.setItem(own('cert'), JSON.stringify(v)); } catch { /* xotira yopiq */ } } };
export const certData = (r) => ({ template: r.template, doc: r.doc, award: r.award, text: r.body, name: r.name, cls: r.class_name, school: r.school, signer: r.signer, date: r.day, place: r.place });
const placeText = (p) => (p ? `${p}-o'rin` : '');
const WHERE = [['group', 'Sinf guruhiga', 'hamma ko\'radi'], ['parent', 'Ota-onaning shaxsiy chatiga', 'faqat o\'sha oila oladi'], ['me', "O'zimga, chop etish uchun", 'asl sifatdagi JPG fayl']];
const whereBox = (me, on) => html`<div class="card">${WHERE.map(([k, t, s]) => { const off = k === 'group' && !me.group; return html`<label class="check"><input type="checkbox" name="to" value="${k}" ${on.includes(k) && !off && 'checked'} ${off && 'disabled'}><span>${t}<br><span class="soft">${off ? 'guruh ulanmagan' : s}</span></span></label>`; })}</div>`;
const picked = () => $$('[name=to]:checked').map((x) => x.value);
const targets = (to) => to.map((k) => ({ group: 'sinf guruhiga', parent: 'ota-onaga', me: "o'zingizga" })[k]).join(', ');
const failText = { group: 'guruhga', parent: 'ota-onaga', me: "o'zingizga" };

export const certViews = {
  async certs(me, _, nav) {
    const l = await api('t/certs');
    let q = '';
    const draw = () => {
      const x = l.filter((c) => `${c.name} ${c.award} ${c.doc}`.toLowerCase().includes(q));
      $('#out').innerHTML = html`${x.length ? html`<div class="list">${x.map((c) => html`<button class="row" data-act="open" data-id="${c.id}"><span class="grow"><b>${c.name}</b><span class="soft">${c.doc}: ${[placeText(c.place), c.award].filter(Boolean).join(', ')}</span><span class="soft">${day(c.created_at)}</span></span><span class="tag ${(c.to_group || c.to_parent) && 'ok'}">${c.to_group ? 'guruhda' : c.to_parent ? 'ota-onada' : "faqat o'zimda"}</span></button>`)}</div>` : html`<div class="card soft">Bunday sertifikat topilmadi.</div>`}`;
    };
    return {
      body: html`<header class="sheet"><h1>Sertifikatlar</h1><p class="soft">Shablonni tanlang, so'zini belgilang, tayyor rasmni yuboring.</p></header>
        <button class="btn wide" data-act="new">Yangi sertifikat</button>
        ${l.length ? html`<h2>Berilganlar</h2>${l.length > 6 && html`<div data-input="find"><input type="search" placeholder="Ism yoki yo'nalish" aria-label="Qidirish" style="margin:0 0 12px"></div>`}<div id="out"></div>`
        : html`<h2>Shablonlar</h2><div class="tpls">${Object.entries(TEMPLATES).map(([k, t]) => html`<button data-act="new" data-t="${k}"><canvas data-tpl="${k}"></canvas><span>${t.name}</span></button>`)}</div>`}`,
      ready: () => (l.length ? draw() : thumbs(me)),
      on: {
        new: (e, b) => nav.go('cert', { template: b.dataset.t }), open: (e, b) => nav.go('certView', { id: b.dataset.id }),
        find: (e) => { q = e.target.value.trim().toLowerCase(); draw(); },
      },
    };
  },

  async cert(me, { template = '', student }, nav) {
    const all = (await api('t/students')).filter((s) => s.status === 'active'), old = saved.get();
    const d = { template: template || old.template || 'klassik', doc: 'Sertifikat', award: AWARDS[0][0], text: AWARDS[0][1][0], cls: me.class_name, school: old.school || me.school || '', signer: old.signer || me.name, date: isoDate() };
    if (!TEMPLATES[d.template]) d.template = 'klassik';
    const win = new Map(); let at = 0, busy = 0, cat = 0;
    if (student && all.some((s) => s.id === Number(student))) win.set(Number(student), null);
    const nameOf = (id) => all.find((s) => s.id === id)?.name;
    const list = () => [...win].map(([id, place]) => ({ ...d, name: nameOf(id), place, student: id }));
    // Tez-tez yozilganda faqat oxirgi holat chiziladi
    const preview = () => {
      const my = ++busy, l = list(); at = Math.min(at, Math.max(0, l.length - 1));
      $('#at').textContent = l.length > 1 ? `${at + 1}/${l.length}: ${l[at].name}` : l.length ? l[0].name : "O'quvchini pastdan tanlang";
      $$('.pv .btn').forEach((b) => { b.hidden = l.length < 2; });
      $('#send').textContent = l.length > 1 ? `${l.length} ta sertifikatni yuborish` : 'Sertifikatni yuborish';
      setTimeout(async () => {
        if (my !== busy) return;
        const c = document.createElement('canvas');
        try { await drawCert(c, l[at] || { ...d, name: "O'quvchi ismi", place: null }, 1000); } catch { toast("Shriftlar yuklanmadi. Internetni tekshirib, qayta oching."); return; }
        const to = $('#pv'); if (my !== busy || !to) return;
        to.width = c.width; to.height = c.height; to.getContext('2d').drawImage(c, 0, 0);
      }, 60);
    };
    const words = () => { $('#words').innerHTML = html`${AWARDS[cat]?.[1].map((t, i) => html`<label class="opt"><input type="radio" name="w" value="${i}" data-change="word" ${t === d.text && 'checked'}><span>${t}</span></label>`)}`; };
    const people = () => { $('#who').innerHTML = html`${all.map((s) => html`<div class="row"><label class="check grow"><input type="checkbox" value="${s.id}" data-change="who" ${win.has(s.id) && 'checked'}><span>${s.name}</span></label>
      ${win.has(s.id) && html`<select data-change="place" data-id="${s.id}" aria-label="${s.name}: o'rni">${[['', "O'rinsiz"], [1, "1-o'rin"], [2, "2-o'rin"], [3, "3-o'rin"]].map(([v, t]) => html`<option value="${v}" ${(win.get(s.id) || '') === v && 'selected'}>${t}</option>`)}</select>`}</div>`)}`; };
    const field = (k, v) => { d[k] = v; preview(); };
    return {
      body: html`<header class="sheet"><h1>Yangi sertifikat</h1></header>
        <div class="pv"><canvas id="pv" width="1000" height="707" role="img" aria-label="Sertifikat ko'rinishi"></canvas><div><button type="button" class="btn alt small" data-act="step" data-n="-1" aria-label="Oldingisi" hidden>‹</button><span id="at"></span><button type="button" class="btn alt small" data-act="step" data-n="1" aria-label="Keyingisi" hidden>›</button></div></div>
        <h2>Shablon</h2><div class="tpls strip">${Object.entries(TEMPLATES).map(([k, t]) => html`<button data-act="tpl" data-t="${k}" aria-pressed="${k === d.template}"><canvas data-tpl="${k}"></canvas><span>${t.name}</span></button>`)}</div>
        <h2>Hujjat nomi</h2><div class="chips wrap" style="margin-top:0">${DOCS.map((t) => html`<button class="chip" data-act="doc" aria-pressed="${t === d.doc}">${t}</button>`)}</div>
        <h2>Nima uchun</h2><div class="chips" id="cats">${AWARDS.map(([t], i) => html`<button class="chip" data-act="cat" data-i="${i}" aria-pressed="${i === cat}">${t}</button>`)}</div>
        <div id="words"></div>
        <div class="card" style="margin-top:12px" data-input="edit"><label class="f" style="margin-top:0">Yo'nalish nomi<input name="award" maxlength="60" value="${d.award}"></label><label class="f">Taqdirlash so'zi<textarea name="text" maxlength="260">${d.text}</textarea></label></div>
        <h2>Kimga va nechanchi o'rin</h2>
        ${all.length ? html`<div class="btns" style="margin:0 0 12px"><button class="btn alt small" data-act="best">Eng yaxshi 3 o'quvchi</button><button class="btn alt small" data-act="everyone">Hammasi</button><button class="btn alt small" data-act="none">Tozalash</button></div><div class="list who" id="who"></div>` : html`<div class="card soft">Hali qabul qilingan o'quvchi yo'q.</div>`}
        <details class="card" style="margin-top:12px"><summary><b>Maktab, sana va imzo</b></summary><div data-input="edit"><label class="f">Maktab (ixtiyoriy)<input name="school" maxlength="80" value="${d.school}" placeholder="Masalan: Toshkent shahri, 12-maktab"></label>
          <label class="f">Sinf<input name="cls" maxlength="40" value="${d.cls}"></label><label class="f">Ustoz ism-familiyasi<input name="signer" maxlength="60" value="${d.signer}"></label><label class="f">Sana<input type="date" name="date" value="${d.date}"></label></div></details>
        <h2>Qayerga yuborilsin</h2>${whereBox(me, ['parent'])}
        <button class="btn wide" id="send" data-act="send">Sertifikatni yuborish</button>`,
      ready: () => { thumbs(me); words(); if (all.length) people(); preview(); },
      on: {
        tpl: (e, b) => { $$('.tpls button').forEach((x) => x.setAttribute('aria-pressed', x === b)); field('template', b.dataset.t); },
        doc: (e, b) => { $$('[data-act=doc]').forEach((x) => x.setAttribute('aria-pressed', x === b)); field('doc', b.textContent); },
        cat: (e, b) => { cat = Number(b.dataset.i); $$('[data-act=cat]').forEach((x) => x.setAttribute('aria-pressed', x === b)); [d.award] = AWARDS[cat]; [d.text] = AWARDS[cat][1]; $('[name=award]').value = d.award; $('[name=text]').value = d.text; words(); preview(); },
        word: (e, x) => { d.text = AWARDS[cat][1][x.value]; $('[name=text]').value = d.text; preview(); },
        edit: (e) => { field(e.target.name, e.target.value); if (e.target.name === 'text') $$('[name=w]').forEach((x) => { x.checked = AWARDS[cat][1][x.value] === d.text; }); },
        who: (e, x) => { const id = Number(x.value); if (x.checked) { win.set(id, null); at = win.size - 1; } else win.delete(id); people(); preview(); $(`#who input[value="${id}"]`)?.focus(); },
        place: (e, x) => { const id = Number(x.dataset.id); win.set(id, Number(x.value) || null); at = [...win.keys()].indexOf(id); preview(); },
        step: (e, b) => { at = (at + Number(b.dataset.n) + win.size) % win.size; preview(); },
        best: async () => {
          const top = (await api('t/stats/30')).students.filter((s) => s.done && s.avg !== null && nameOf(s.id)).sort((a, b) => b.avg - a.avg || b.done - a.done).slice(0, 3);
          if (!top.length) return toast("Oxirgi 30 kunda baholangan ish yo'q");
          win.clear(); top.forEach((s, i) => win.set(s.id, i + 1)); at = 0; people(); preview();
          return toast(top.map((s, i) => `${i + 1}. ${s.name}: ${s.avg}%`).join('\n'));
        },
        everyone: () => { all.forEach((s) => win.has(s.id) || win.set(s.id, null)); people(); preview(); },
        none: () => { win.clear(); people(); preview(); },
        async send(e, btn) {
          const l = list(), to = picked();
          if (!l.length) throw new Error("Avval o'quvchini tanlang");
          if (!to.length) throw new Error('Qayerga yuborishni belgilang');
          if (!d.text.trim()) throw new Error("Taqdirlash so'zini yozing");
          if (!d.date) throw new Error('Sanani tanlang');
          if (!(await ask(`${l.length === 1 ? `${l[0].name} uchun sertifikat` : `${l.length} ta sertifikat`} ${targets(to)} yuborilsinmi?`))) return;
          saved.set({ template: d.template, school: d.school, signer: d.signer });
          const bad = [];
          for (const [i, x] of l.entries()) {
            if (!btn.isConnected) return;
            btn.textContent = `Yuborilmoqda: ${i + 1}/${l.length}`;
            try {
              const r = await api('t/certs', { ...x, to, image: await certJpg(x) });
              const f = to.filter((k) => !r.sent[k]); if (f.length) bad.push(`${x.name}: ${f.map((k) => failText[k]).join(', ')} yetmadi`);
              if (f.length < to.length) win.delete(x.student); // qayta bosilganda ikki marta ketmasin
            } catch (err) { bad.push(`${x.name}: ${err.message}`); }
          }
          if (!bad.length) { tgApp?.HapticFeedback?.notificationOccurred?.('success'); toast('Yuborildi'); await nav.back(); return; }
          people(); preview(); toast(bad.slice(0, 4).join('\n'));
        },
      },
    };
  },

  async certView(me, { id }, nav) {
    const c = (await api('t/certs')).find((x) => x.id === Number(id));
    if (!c) throw new Error("Sertifikat topilmadi. O'chirilgan bo'lishi mumkin.");
    return {
      body: html`<header class="sheet"><h1>${c.name}</h1><p class="soft">${c.doc}: ${[placeText(c.place), c.award].filter(Boolean).join(', ')}</p></header>
        <div class="pv still"><canvas id="pv" width="1000" height="707" role="img" aria-label="${c.name}: ${c.doc}"></canvas></div>
        <h2>Qayta yuborish</h2>${whereBox(me, ['me'])}<button class="btn wide" data-act="send">Yuborish</button>
        <button class="btn bad wide" style="margin-top:12px" data-act="del">Ro'yxatdan o'chirish</button>`,
      ready: () => drawCert($('#pv'), certData(c)).catch(() => toast('Rasm chizilmadi. Internetni tekshiring.')),
      on: {
        async send() {
          const to = picked(); if (!to.length) throw new Error('Qayerga yuborishni belgilang');
          if (!(await ask(`Sertifikat ${targets(to)} yuborilsinmi?`))) return;
          const r = await api(`t/certs/${id}/send`, { to, image: await certJpg(certData(c)) }), f = to.filter((k) => !r.sent[k]);
          toast(f.length ? `${f.map((k) => failText[k]).join(', ')} yetmadi` : 'Yuborildi');
        },
        del: async () => { if (await ask("Sertifikat ro'yxatdan va ota-ona ilovasidan o'chadi. Yuborilgan rasm chatda qoladi. O'chirilsinmi?")) { await api(`t/certs/${id}/delete`, {}); nav.back(); } },
      },
    };
  },
};

function thumbs(me) {
  const d = { doc: 'Diplom', award: 'Matematika bilimdoni', text: "A'lo bilimi uchun taqdirlanadi.", name: 'Aliyev Ali', cls: me.class_name, signer: me.name, date: isoDate(), place: 1 };
  $$('[data-tpl]').forEach((c) => drawCert(c, { ...d, template: c.dataset.tpl }, 360).catch(() => {}));
}
