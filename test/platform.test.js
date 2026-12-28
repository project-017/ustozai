import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { addTeacher, as, asBot, asPlatform, appSql, bots, calls, cron, hook, sql, tgDead } from './env.js';
import { tkDate, addDays } from '../lib/time.js';

const { loginOf } = await import('../lib/admin.js');
after(() => sql.end());
const tok = (n) => `${n}:${'A'.repeat(35)}`, jpg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 1]).toString('base64')}`;
const A = as(900, 'Egasi'), today = tkDate(), plus = (n) => tkDate(addDays(new Date(), n));
const make = { name: 'Karimova Nodira', school: '7-maktab', class_name: '4-A', phone: '+998901234567', price: 50000, trial: 14, parent_token: tok(11111), teacher_token: tok(22222) };
const two = { id: 2, parent: tok(11111), teacher: tok(22222) }, T = {}, P2 = as(50, 'Ota', null, two);
const adminHook = (u) => hook(u, bots.hookSecret('admin'), 'hook/admin');
const until = async (id = 2) => (await sql`select paid_until::text u from bots where id = ${id}`)[0].u;

test('panelga login va parol bilan kiriladi', async () => {
  const { hashPass } = await import('../lib/auth.js'), X = as(901);
  await bots.setConfig('admin_token', '3:admin'); assert.equal((await A('a/login', { login: 'ega', password: 'birinchi1' })).status, 403); // hali o'rnatilmagan
  await bots.setConfig('admin_login', 'ega'); await bots.setConfig('admin_pass', await hashPass('birinchi1'));
  const no = await A('a/home'); assert.equal(no.status, 401); assert.equal(no.body.login, true);
  assert.equal((await A('a/login', { login: 'ega', password: 'xato' })).status, 403); assert.equal((await A('a/login', { login: 'boshqa', password: 'birinchi1' })).status, 403);
  assert.equal((await A('a/login', { login: 'Ega', password: 'birinchi1' })).status, 200); assert.equal((await A('a/home')).status, 200); assert.equal((await A('a/me')).body.login, 'ega');
  assert.equal((await X('a/home')).status, 401); // boshqa Telegram akkaunti kirmagan
  await Promise.all(Array.from({ length: 8 }, () => X('a/login', { login: 'ega', password: 'taxmin' }))); assert.equal((await X('a/login', { login: 'ega', password: 'birinchi1' })).status, 429);
  await sql`delete from login_attempts`; assert.equal((await X('a/login', { login: 'ega', password: 'birinchi1' })).status, 200);
  assert.equal((await A('a/access', { login: 'ega2', old: 'xato', next: '' })).status, 403); assert.equal((await A('a/access', { login: 'ega2', old: 'birinchi1', next: 'qisqa' })).status, 400);
  assert.equal((await A('a/access', { login: 'ega2', old: 'birinchi1', next: 'ikkinchi2' })).status, 200);
  assert.equal((await A('a/home')).status, 200); assert.equal((await X('a/home')).status, 401); // parol almashsa, boshqalar chiqadi
  assert.equal((await X('a/login', { login: 'ega', password: 'birinchi1' })).status, 403);
  await A('a/logout', {}); assert.equal((await A('a/home')).status, 401); assert.equal((await A('a/login', { login: 'ega2', password: 'ikkinchi2' })).status, 200);
  assert.equal((await hook({ message: {} }, 'hook', 'hook/admin')).status, 403); assert.equal((await as(900)('me')).status, 200);
  assert.ok(!(await sql`select value from platform where key = 'admin_pass'`)[0].value.includes('ikkinchi2'));
});

test('sozlamalar', async () => {
  const s = { price: 50000, trial_days: 14, grace_days: 3, auto_block: true, card: '8600 1234', holder: 'Egasi E', support: '@egasi_bot' };
  assert.equal((await A('a/settings', { ...s, price: 'x' })).status, 400); assert.equal((await A('a/settings', { ...s, price: '' })).status, 400);
  assert.equal((await A('a/settings', s)).status, 200);
  const g = (await A('a/settings')).body; assert.equal(g.support, 'egasi_bot'); assert.equal(g.auto_block, true); assert.equal(g.ai, false);
  assert.equal((await A('a/ai-key', { key: 'platform-kalit' })).status, 200); assert.equal((await A('a/settings')).body.ai, true);
  const raw = await sql`select value from platform where key in ('gemini_key', 'admin_token')`; assert.ok(raw.every((r) => !/platform-kalit|3:admin/.test(r.value)));
});

test('yangi bot ochish va o\'rnatish', async () => {
  for (const x of [{ name: 'K' }, { school: '' }, { parent_token: 'salom' }, { price: -1 }, { trial: '' }, { teacher_token: make.parent_token }, { parent_token: '1:test' }]) assert.equal((await A('a/bots', { ...make, ...x })).status, 400, JSON.stringify(x));
  tgDead.add(33333); assert.match((await A('a/bots', { ...make, parent_token: tok(33333) })).body.error, /qabul qilmadi/);
  calls.length = 0;
  const r = await A('a/bots', make); assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.id, 2); assert.equal(r.body.login, 'karimova'); assert.equal(r.body.problem, null);
  const hooks = calls.filter((c) => c.method === 'setWebhook'); assert.equal(hooks.length, 2);
  assert.deepEqual(hooks.map((c) => c.url).sort(), ['https://app.test/api/hook/2/parent', 'https://app.test/api/hook/2/ustoz']);
  assert.deepEqual(calls.filter((c) => c.method === 'setChatMenuButton').map((c) => c.menu_button.web_app.url).sort(), ['https://app.test/?b=2', 'https://app.test/ustoz/?b=2']);
  assert.equal(await until(), plus(14));
  assert.equal((await A('a/bots', make)).status, 409);
  const raw = (await sql`select * from bots where id = 2`)[0]; assert.ok(!raw.parent_token.includes('AAAA'));
  assert.ok(!JSON.stringify([(await A('a/bots')).body, (await A('a/bots/2')).body, (await A('a/home')).body]).includes('token'));
  // O'qituvchi berilgan parol bilan kiradi va uni almashtiradi
  assert.equal((await as(60)('t/login', { login: 'karimova', password: r.body.password })).status, 403); // boshqa botda bu login yo'q
  Object.assign(T, (await as(60, 'Nodira', null, two)('t/login', { login: 'karimova', password: r.body.password })).body);
  assert.equal((await as(60, 'Nodira', T, two)('t/password', { old: r.body.password, next: 'yangiparol9' })).status, 200);
  const me = (await as(60, 'Nodira', T, two)('t/me')).body; assert.equal(me.class_name, '4-A'); assert.equal(me.ai, true); assert.equal(me.sub.left, 14); assert.equal(me.parent_bot, 'bot11111bot');
});

test('botlar bir-birining ma\'lumotini ko\'rmaydi', async () => {
  await addTeacher('ona', 'onaparol1', true);
  const S1 = (await as(70)('t/login', { login: 'ona', password: 'onaparol1' })).body, T1 = as(70, 'Ona', S1), T2 = as(60, 'Nodira', T, two), P1 = as(50, 'Ota');
  // Bitta ota-onaning ikki farzandi ikki xil sinfda
  for (const [P, n] of [[P1, 'Birinchi Bola'], [P2, 'Ikkinchi Bola']]) assert.equal((await P('register', { name: n, adult: true, consent: true })).status, 200);
  const [k1, k2] = [(await P1('me')).body.children, (await P2('me')).body.children].map((l) => (assert.equal(l.length, 1), l[0].id));
  await T2(`t/student/${k1}`, { action: 'approve' }); assert.equal((await sql`select status from students where id = ${k1}`)[0].status, 'pending');
  await T1(`t/student/${k1}`, { action: 'approve' }); await T2(`t/student/${k2}`, { action: 'approve' });
  assert.equal((await P2(`child/${k1}`)).status, 404); assert.equal((await P2(`child/${k2}`)).status, 200);
  assert.deepEqual((await T2('t/students')).body.map((s) => s.id), [k2]); assert.deepEqual((await T1('t/students')).body.map((s) => s.id), [k1]);
  assert.equal((await as(70, 'Ona', S1, two)('t/me')).status, 401); // sessiya boshqa botga o'tmaydi
  assert.equal((await as(70, 'Ona', S1, { ...two, id: 1 })('t/me')).status, 401); // imzo ham
  assert.equal((await as(50, 'Ota', null, { id: 99, parent: tok(11111) })('me')).status, 404);
  // Sozlamalar alohida
  await T2('t/settings', { class_name: 'Boshqa sinf', publish_time: '08:00', due_time: '19:00', subjects: ['Matematika'] });
  assert.equal((await T1('t/me')).body.class_name, '4-sinf');
  // Bazaning o'zi ham ajratadi
  await assert.rejects(async () => { await appSql`select 1`; }, /ko'rsatilmagan/);
  for (const t of ['users', 'students', 'teachers', 'settings', 'sessions']) {
    const r = await asBot({ id: 2 }, () => appSql`select distinct bot_id from ${appSql(t)}`); assert.deepEqual([...r].map((x) => x.bot_id), [2], t);
  }
  assert.equal((await asBot({ id: 2 }, () => appSql`update students set note = 'x' where id = ${k1} returning id`)).length, 0);
  await assert.rejects(() => asBot({ id: 2 }, () => appSql`insert into settings (bot_id, key, value) values (1, 'x', 'y')`), /row-level security/);
  assert.equal((await asBot({ id: 2 }, () => appSql`select 1 from bots`)).length, 0); assert.equal((await asBot({ id: 2 }, () => appSql`select 1 from platform`)).length, 0);
  assert.equal((await asPlatform(() => appSql`select 1 from students`)).length, 2);
});

test('o\'qituvchi faolligi: kirish, funksiya, holat', async () => {
  const T2 = as(60, 'Nodira', T, two), row = async () => (await sql`select visits, used from teacher_days where bot_id = 2 and day = ${today}`)[0];
  await T2('t/home'); assert.equal((await row()).visits, 1);
  await sql`update teacher_days set last_at = now() - interval '40 minutes' where bot_id = 2`; await T2('t/home'); await T2('t/home'); assert.equal((await row()).visits, 2);
  await sql`insert into settings (bot_id, key, value) values (2, 'group_id', '-2')`;
  for (const t of ['Bir', 'Ikki']) assert.equal((await T2('t/announce', { text: t })).status, 200);
  assert.equal((await T2('t/announce', { text: '' })).status, 400); assert.equal((await row()).used.elon, 2); // xato urinish sanalmaydi
  await sql`delete from settings where bot_id = 2 and key = 'group_id'`;
  let b = (await A('a/bots/2')).body; assert.equal(b.mood, 'live'); assert.equal(b.days, 1); assert.equal(b.visits.length, 30); assert.equal(b.visits.at(-1).n, 2); assert.equal(b.used.find((x) => x.key === 'elon').n, 2); assert.equal(b.parents_now, 1);
  const s = (await A('a/stats/7')).body, me = s.bots.find((x) => x.id === 2); assert.equal(me.days, 1); assert.equal(me.visits, 2); assert.equal(s.days.at(-1).n, s.kpi.busy); assert.equal(s.funnel[0][1], 2); assert.equal(s.funnel[1][1], 2);
  assert.ok(!JSON.stringify([s, b]).includes('Ikkinchi Bola'));
  await sql`update teacher_days set last_at = now() - interval '9 days', day = day - 9 where bot_id = 2`;
  b = (await A('a/bots/2')).body; assert.equal(b.mood, 'gone'); assert.equal(b.quiet, 9); assert.equal(b.days, 0); assert.equal((await A('a/stats/7')).body.kpi.busy_before >= 1, true);
});

test('webhook va jadval har bir botda o\'z tokeni bilan ishlaydi', async () => {
  const start = { message: { chat: { id: 50, type: 'private' }, from: { id: 50 }, text: '/start' } };
  assert.equal((await hook(start, 'hook', 'hook/2/parent')).status, 403); assert.equal((await hook(start, bots.hookSecret('2:teacher'), 'hook/2/parent')).status, 403);
  calls.length = 0; await hook(start, bots.hookSecret('2:parent'), 'hook/2/parent');
  assert.equal(calls[0].token, tok(11111)); assert.match(calls[0].reply_markup.inline_keyboard[0][0].web_app.url, /\?b=2$/);
  await sql`insert into settings (bot_id, key, value) values (1, 'group_id', '-1'), (2, 'group_id', '-2')`;
  await sql`insert into assignments (bot_id, subject, topic, status, publish_at, due_at) select b, 'Fan', 'Mavzu ' || b, 'scheduled', now() - interval '1 minute', now() + interval '5 hours' from unnest(array[1, 2]) b`;
  calls.length = 0; await cron();
  const g = (id) => calls.filter((c) => c.chat_id === id); assert.equal(g('-1').length, 1); assert.equal(g('-2').length, 1);
  assert.equal(g('-2')[0].token, tok(11111)); assert.match(g('-2')[0].text, /Mavzu 2/); assert.match(g('-2')[0].reply_markup.inline_keyboard[0][0].url, /bot11111bot/);
});

test('to\'lov: chek, tasdiqlash, bir marta uzayish', async () => {
  const T2 = as(60, 'Nodira', T, two);
  const s = (await T2('t/sub')).body; assert.equal(s.price, 50000); assert.equal(s.card, '8600 1234'); assert.equal(s.support, 'egasi_bot');
  assert.equal((await T2('t/pay', { months: 2, image: jpg })).status, 400); assert.equal((await T2('t/pay', { months: 1 })).status, 400);
  calls.length = 0; assert.equal((await T2('t/pay', { months: 3, image: jpg, note: 'Click' })).status, 200);
  const ph = calls.find((c) => c.method === 'sendPhoto'); assert.equal(ph.token, '3:admin'); assert.match(ph.raw, /150 000 so'm/);
  assert.equal((await T2('t/pay', { months: 1, image: jpg })).status, 409);
  const p = (await A('a/home')).body.pending; assert.equal(p.length, 1); assert.equal((await A(`a/receipt/${p[0].id}`)).status, 200);
  const before = await until(), press = (id) => adminHook({ callback_query: { id: '1', from: { id }, data: `pay:ok:${p[0].id}`, message: { chat: { id }, message_id: 1 } } });
  await press(901); assert.equal(await until(), before);
  await Promise.all([press(900), press(900), A(`a/payments/${p[0].id}`, { ok: true })]);
  const want = new Date(`${before}T00:00:00Z`); const d = want.getUTCDate(); want.setUTCDate(1); want.setUTCMonth(want.getUTCMonth() + 3); want.setUTCDate(Math.min(d, new Date(Date.UTC(want.getUTCFullYear(), want.getUTCMonth() + 1, 0)).getUTCDate()));
  assert.equal(await until(), want.toISOString().slice(0, 10));
  assert.ok(calls.some((c) => c.token === tok(22222) && /qabul qilindi/.test(c.text || '')));
  await T2('t/pay', { months: 1, image: jpg }); const [n] = (await A('a/home')).body.pending, u = await until();
  assert.equal((await A(`a/payments/${n.id}`, { ok: false })).status, 200); assert.equal(await until(), u);
  assert.equal((await A('a/payments', { bot: 2, months: 1, amount: 40000, method: 'naqd' })).status, 200); assert.notEqual(await until(), u);
  assert.equal((await A('a/payments', { bot: 1, months: 1, amount: 1, method: 'naqd' })).status, 400); // bepul bot
  const m = (await A('a/payments')).body.money; assert.equal(m.length, 6); assert.equal(m.at(-1).sum, 190000);
});

test('muddat tugashi: eslatma, to\'xtash, to\'lovdan keyin ochilish', async () => {
  const T2 = as(60, 'Nodira', T, two), noon = new Date(`${today}T12:00:00+05:00`);
  const run = async (left) => { await sql`update bots set paid_until = ${plus(left)} where id = 2`; await sql`delete from platform where key = 'daily'`; bots.forget(2); calls.length = 0; await cron(noon); return calls.filter((c) => c.method === 'sendMessage' && /obuna/i.test(c.text)); };
  let m = await run(3); assert.ok(m.some((c) => c.token === tok(22222) && /3 kundan keyin/.test(c.text))); assert.ok(m.some((c) => c.token === '3:admin'));
  calls.length = 0; await cron(noon); assert.equal(calls.filter((c) => /obuna/i.test(c.text || '')).length, 0); // kuniga bir marta
  assert.equal((await run(8)).length, 0);
  m = await run(-1); assert.ok(m.some((c) => /Yana 3 kun/.test(c.text))); assert.equal((await T2('t/home')).status, 200);
  m = await run(-4); assert.ok(m.some((c) => /to'xtadi/.test(c.text)));
  assert.equal((await T2('t/home')).status, 402); assert.equal((await P2('me')).status, 402); assert.equal((await as(50, 'Ota')('me')).status, 200);
  assert.equal((await T2('t/me')).body.lock, 'unpaid'); assert.equal((await T2('t/sub')).status, 200);
  await T2('t/pay', { months: 1, image: jpg }); await A(`a/payments/${(await A('a/home')).body.pending[0].id}`, { ok: true });
  assert.equal((await T2('t/home')).status, 200); assert.equal((await P2('me')).status, 200); assert.ok((await until()) > today);
});

test('botni boshqarish: pauza, token, parol, tekshirish, o\'chirish', async () => {
  const T2 = as(60, 'Nodira', T, two);
  await A('a/bots/2/status', { on: false }); assert.equal((await P2('me')).status, 402); await A('a/bots/2/status', { on: true }); assert.equal((await P2('me')).status, 200);
  assert.equal((await A('a/bots/2', { ...make, price: 60000, paid_until: '' })).status, 400);
  assert.equal((await A('a/bots/2', { ...make, name: 'Karimova N', price: 60000, paid_until: plus(5) })).status, 200); assert.equal((await A('a/bots/2')).body.state, 'active');
  assert.equal((await A('a/bots/2/token', { kind: 'parent', token: tok(22222) })).status, 400);
  assert.equal((await A('a/bots/2/token', { kind: 'parent', token: tok(44444) })).body.username, 'bot44444bot'); assert.equal((await P2('me')).status, 401);
  assert.equal((await A('a/bots/2/message', { text: 'Salom' })).status, 200); assert.equal((await A('a/announce', { text: 'Yangilik' })).body.sent, 2);
  const c = (await A('a/bots/2/check', {})).body; assert.equal(c.length, 2);
  tgDead.add(44444); await sql`delete from platform where key = 'daily'`; await cron(new Date(`${today}T12:00:00+05:00`)); assert.match((await A('a/bots/2')).body.problem, /tokeni ishlamayapti/);
  const r = (await A('a/bots/2/password', {})).body; assert.equal(r.password.length, 10); assert.equal((await T2('t/me')).status, 401);
  assert.equal((await A('a/stats/7')).body.bots.length, 2);
  assert.equal((await A('a/bots/1/delete', { name: 'Asosiy' })).status, 409); assert.equal((await A('a/bots/2/delete', { name: 'boshqa' })).status, 400);
  assert.equal((await A('a/bots/2/delete', { name: 'Karimova N' })).status, 200);
  assert.equal((await sql`select count(*)::int n from students where bot_id = 2`)[0].n, 0); assert.equal((await sql`select count(*)::int n from students`)[0].n, 1);
});

test('login ismdan yasaladi', () => {
  for (const [a, b] of [["O'rinova Laylo", 'orinova'], ['Ўринова Лайло', 'orinova'], ['Шарипова М', 'sharipova'], ['Li', 'ustoz']]) assert.equal(loginOf(a), b);
});
