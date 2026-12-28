import { tgApp, $, $$, html, api, toast, session } from './ui.js';

const { app, owl } = document.body.dataset, staff = app === 'teacher';
const mod = await import({ teacher: './teacher.js', admin: './admin.js' }[app] || './parent.js');
const views = mod.teacherViews || mod.adminViews || mod.parentViews, tabsFor = mod.tabsFor;

const icon = (d) => html`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const TABS = app === 'admin' ? [
  ['home', 'Dashboard', 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z'],
  ['bots', 'Botlar', 'M5 9h14v10H5zM12 9V5M9 14v.5M15 14v.5M2.5 13v3M21.5 13v3'],
  ['stats', 'Statistika', 'M5 20V11M12 20V4M19 20v-6'],
  ['pay', "To'lovlar", 'M3 6h18v13H3zM3 10h18M7 15h4'],
  ['settings', 'Sozlamalar', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4'],
] : !staff ? [
  ['home', 'Darslar', 'M12 6.5C10 5 7 4.5 4 4.5v14c3 0 6 .5 8 2 2-1.5 5-2 8-2v-14c-3 0-6 .5-8 2zM12 6.5v14'],
  ['results', 'Natijalar', 'M4 19l5-6 4 3 7-9M15 7h5v5'],
  ['games', "O'yinlar", 'M9 4h6v3.5a1.8 1.8 0 1 0 0 3.6V15H5V4h4zM15 11h4v9H9v-5'],
] : [
  ['today', 'Bugun', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['assignments', 'Topshiriqlar', 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3'],
  ['stats', 'Tahlil', 'M5 20V11M12 20V4M19 20v-6'],
  ['students', "O'quvchilar", 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5'],
  ['more', 'Boshqaruv', 'M4 7h16M4 12h16M4 17h16'],
];
let me, stack = [], current = {}, turn = 0;
const root = $('#app');

function theme() {
  const dark = tgApp?.initData ? tgApp.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (tgApp?.isVersionAtLeast?.('6.1')) { const s = getComputedStyle(document.documentElement); tgApp.setHeaderColor(s.getPropertyValue('--hero').trim()); tgApp.setBackgroundColor(s.getPropertyValue('--bg').trim()); }
}

const nav = {
  show(v) { current = v; root.innerHTML = v.body; scrollTo(0, 0); v.ready?.(root); },
  async render() {
    const [name, args] = stack.at(-1), my = ++turn;
    tgApp?.BackButton?.[stack.length > 1 ? 'show' : 'hide']?.();
    const bar = $('#tabs');
    bar.hidden = !me || me.must_change || me.lock || (tabsFor && !tabsFor(me, stack[0][0]));
    if (!bar.hidden) bar.innerHTML = html`${TABS.map(([k, l, d]) => html`<button data-tab="${k}" ${stack[0][0] === k && 'aria-current=page'}>${icon(d)}${l}</button>`)}`;
    root.innerHTML = `<p class="load"><img src="${owl}" alt="">${name === 'gap' ? 'Mashq tayyorlanmoqda…' : 'Yuklanmoqda…'}</p>`;
    try {
      const v = await views[name](me, args, nav);
      if (my === turn) nav.show(v);
    } catch (e) {
      if (e.login) return;
      if (my === turn) nav.show({ body: html`<div class="card" style="margin-top:20px"><p>${e.message}</p><div class="btns"><button class="btn alt" data-act="retry">Qayta urinish</button></div></div>`, on: { retry: () => nav.render() } });
    }
  },
  go(name, args = {}) { stack.push([name, args]); return nav.render(); },
  replace(name, args = {}) { stack[stack.length - 1] = [name, args]; return nav.render(); },
  back() { if (stack.length > 1) stack.pop(); return nav.render(); },
  home() { stack.length = 1; return nav.render(); },
  tab(name) { stack = [[name, {}]]; return nav.render(); },
  refresh: () => nav.render(),
  async me() { me = await api({ admin: 'a/me', teacher: 't/me' }[app] || 'me'); },
  login() { me = null; stack = [['login', {}]]; return nav.render(); },
  async reload() { await nav.me(); start(); await nav.render(); },
};

function start() {
  stack = app === 'admin' ? [['home', {}]] : staff ? [[me.must_change ? 'password' : me.lock ? 'sub' : 'today', {}]] : [[me.children.length ? 'home' : 'register', {}]];
}

let busy = false;
async function run(name, e, el) {
  const fn = current.on?.[name];
  if (!fn || busy) return;
  busy = true;
  const btns = $$('button', root).filter((b) => !b.disabled);
  const lock = setTimeout(() => btns.forEach((b) => { b.disabled = true; }), 0);
  try { await fn(e, el); } catch (err) { toast(err.message); } finally {
    clearTimeout(lock); btns.forEach((b) => { b.disabled = false; }); busy = false;
  }
}
root.addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b) run(b.dataset.act, e, b); });
root.addEventListener('submit', (e) => { e.preventDefault(); run(e.target.dataset.act, e, e.target); });
root.addEventListener('change', (e) => { const n = e.target.dataset.change; if (n) run(n, e, e.target); });
root.addEventListener('input', (e) => { const f = e.target.closest('[data-input]'); if (f) current.on[f.dataset.input](e, f); });
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b && !busy) nav.tab(b.dataset.tab); });

theme();
tgApp?.ready?.(); tgApp?.expand?.();
tgApp?.onEvent?.('themeChanged', theme);
// Sessiya tugagan yoki yopilgan bo'lsa, istalgan so'rovdan keyin kirish sahifasi ochiladi
addEventListener('need-login', () => { session.set(''); if (stack[0]?.[0] !== 'login') setTimeout(nav.login); });
tgApp?.BackButton?.onClick?.(() => { if (!busy) nav.back(); });
try {
  await nav.me(); start();
  const q = new URLSearchParams(location.search);
  if (app === 'admin') { if (q.get('v') === 'pay') stack = [['pay', {}]]; } else if (staff) { const ok = !me.must_change && !me.lock; if (ok && q.get('v') === 'stats') stack = [['stats', {}]]; if (ok && me.sub && q.get('v') === 'sub') stack.push(['sub', {}]); if (ok && q.get('s')) stack.push(['review', { id: q.get('s') }]); } else if (me.children.length) {
    if (q.get('c')) stack = [['home', { c: q.get('c') }]];
    if (q.get('v') === 'results') stack = [['results', { c: q.get('c') }]];
    if (q.get('v') === 'yangi') stack.push(['register', {}]);
    if (q.get('a') && q.get('c')) stack.push(['task', { c: q.get('c'), a: q.get('a') }]);
  }
  await nav.render();
} catch (e) {
  if (!e.login) root.innerHTML = html`<div class="card" style="margin-top:20px"><h3>Ilova ochilmadi</h3><p>${e.message}</p>${e.status === 401 && html`<p class="soft">Telegram'da botni ochib, «Ilovani ochish» tugmasini bosing.</p>`}</div>`;
}
