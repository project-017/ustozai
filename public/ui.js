export const tgApp = window.Telegram?.WebApp;
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const val = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : v === null || v === undefined || v === false ? '' : escape(v));
// Barcha qiymatlar avtomatik ekranlanadi
export const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + val(v[i - 1]) + x));

let timer;
export function toast(m) {
  const t = $('#toast'); t.textContent = m; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 4000);
}

// Bitta manzilda ko'p bot ishlaydi: qaysi biri ekanini b bildiradi. Saqlanadigan narsalar ham bot bo'yicha alohida.
export const BOT = document.body.dataset.app === 'admin' ? 'admin' : new URLSearchParams(globalThis.location?.search).get('b') || '1';
export const own = (key) => (BOT === '1' ? key : `${key}:${BOT}`);

export const session = {
  get: () => { try { return localStorage.getItem(own('session')) || ''; } catch { return ''; } },
  set: (v) => { try { if (v) localStorage.setItem(own('session'), v); else localStorage.removeItem(own('session')); } catch { /* xotira yopiq */ } },
};
const staff = document.body.dataset.app === 'teacher';

async function call(path, body, again = !body) {
  let r;
  try {
    r = await fetch(`/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-init-data': tgApp?.initData || '', 'x-bot': BOT, ...(staff && { 'x-session': session.get() }), ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout?.(body ? 65_000 : 15_000),
    });
  } catch {
    if (again) return call(path, body, false);
    throw new Error("Internet sekin yoki uzilgan. Qayta urinib ko'ring.");
  }
  if (r.status >= 500 && again) { await new Promise((ok) => { setTimeout(ok, 800); }); return call(path, body, false); }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    if (e.login) dispatchEvent(new Event('need-login'));
    throw Object.assign(new Error(e.error || "Xato yuz berdi. Qayta urinib ko'ring."), { login: e.login, status: r.status });
  }
  return r;
}
export const api = async (path, body) => (await call(path, body)).json();
export const blobUrl = async (path) => URL.createObjectURL(await (await call(path)).blob());
export const photoUrl = (id) => blobUrl(`${staff ? 't/' : ''}photo/${id}`);

export const ask = (m) => new Promise((ok) => {
  if (tgApp?.initData && tgApp.isVersionAtLeast('6.2')) tgApp.showConfirm(m, ok); else ok(confirm(m));
});

// Rasmni telefonda kichraytirib, JPEG qilib beradi
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error("Bu rasmni ochib bo'lmadi. Boshqa rasm tanlang."); });
    for (const [max, q] of [[1400, .6], [1200, .55], [1050, .5], [900, .4], [750, .35]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length < 280_000) return d;
    }
    throw new Error('Rasm juda katta');
  } finally { URL.revokeObjectURL(url); }
}

const TZ = 'Asia/Tashkent';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const isoDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
export const hm = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(d));
export const day = (d) => {
  const s = isoDate(d), diff = Math.round((new Date(s) - new Date(isoDate())) / 864e5);
  return { 0: 'bugun', 1: 'ertaga', '-1': 'kecha' }[diff] || `${+s.slice(8)}-${MONTHS[+s.slice(5, 7) - 1]}`;
};
export const mark = (g, big) => html`<span class="mark ${big && 'big'}" aria-label="Baho ${g}">${g}</span>`;
export const bar = (p) => html`<div class="bar"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></div>`;
export const meter = (label, p, sub) => html`<div class="meter"><div><span>${label}${sub && html` <span class="soft">${sub}</span>`}</span><b>${p === null ? '–' : `${p}%`}</b></div>${bar(p)}</div>`;
export const empty = (text) => html`<div class="card empty"><img src="${document.body.dataset.owl}" alt=""><p>${text}</p></div>`;
