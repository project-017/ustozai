import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { addTeacher, as, ai, calls, cron, handle, hook, initData, sql, teacherHook } from './env.js';
import { tkDate, tkTime, addDays } from '../lib/time.js';

after(() => sql.end());
const ses = {};
const T = as(1, 'Ustoz', ses), P = as(2, 'Ona'), X = as(3, 'Begona');
const jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
const C = (a, text = '5 + 5 = ?') => ({ type: 'choice', text, options: ['9', '10', a], answer: '10', skill: "Qo'shish", explanation: 'e' });
const wait = async (f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => { setTimeout(r, 30); }); } assert.fail('kutilgan holat kelmadi'); };
const when = (h = 24) => { const d = new Date(Date.now() + h * 3600e3); return { due_date: tkDate(d), due_time: tkTime(d) }; };
let kid, a1;

test('kirish himoyasi', async () => {
  const get = (h) => handle(new Request('https://app.test/api/me', { headers: { 'x-init-data': h } })).then((r) => r.status);
  assert.equal(await get(''), 401);
  assert.equal(await get(initData(1, 'A').replace('%22A%22', '%22B%22')), 401);
  assert.equal(await get(initData(1, 'A', Date.now() - 2 * 864e5)), 401);
  assert.equal((await hook({}, 'xato')).status, 403);
  assert.equal((await handle(new Request('https://app.test/api/cron'))).status, 403);
});

test('ustozlar ilovasi: login, parol, sessiya', async () => {
  await addTeacher('ona', 'vaqtinchalik1', true, true);
  assert.equal((await T('t/home')).status, 401);
  assert.equal((await T('t/login', { login: 'ona', password: 'xato' })).status, 403);
  const r = await T('t/login', { login: ' ONA ', password: 'vaqtinchalik1' });
  assert.equal(r.status, 200); ses.token = r.body.token;
  assert.equal((await T('t/me')).body.must_change, true);
  assert.equal((await T('t/home')).status, 403, 'parol almashtirilmaguncha yopiq');
  assert.equal((await T('t/password', { old: 'xato', next: 'yangiparol9' })).status, 403);
  assert.equal((await T('t/password', { old: 'vaqtinchalik1', next: 'qisqa' })).status, 400);
  assert.equal((await T('t/password', { old: 'vaqtinchalik1', next: 'yangiparol9' })).status, 200);
  assert.equal((await T('t/home')).status, 200);
  assert.equal((await as(3, 'B', ses)('t/home')).status, 401, "sessiya boshqa Telegram akkauntida ishlamaydi");
  const viaParent = await handle(new Request('https://app.test/api/t/home', { headers: { 'x-init-data': initData(1, 'Ustoz'), 'x-session': ses.token } }));
  assert.equal(viaParent.status, 401, "ota-ona boti imzosi bilan kirib bo'lmaydi");
  assert.equal((await T('me')).body.role, 'guest');
  const [t] = await sql`select pass from teachers`; assert.ok(!t.pass.includes('yangiparol9'));
});

test('parolni terib topishdan himoya', async () => {
  const B = as(66);
  const l = await Promise.all(Array.from({ length: 12 }, () => B('t/login', { login: 'ona', password: 'x' })));
  assert.ok(l.filter((x) => x.status === 403).length <= 5);
  assert.equal((await B('t/login', { login: 'ona', password: 'yangiparol9' })).status, 429);
});

test("qo'shimcha ustoz: ochish, huquq, yopish, o'chirish", async () => {
  const c = await T('t/teachers', { name: 'Nodira Karimova', login: 'Nodira' });
  assert.equal(c.body.login, 'nodira'); assert.ok(c.body.password.length >= 10);
  assert.equal((await T('t/teachers', { name: 'Boshqa Ustoz', login: 'nodira' })).status, 409);
  assert.equal((await T('t/teachers', { name: 'Boshqa Ustoz', login: 'a b' })).status, 400);
  const s2 = {}, N = as(7, 'N', s2);
  s2.token = (await N('t/login', c.body)).body.token;
  await N('t/password', { old: c.body.password, next: 'nodiraparol' });
  assert.equal((await N('t/home')).status, 200);
  for (const [p, b] of [['t/teachers'], ['t/teachers', { name: 'Yana Ustoz', login: 'yana' }], ['t/settings', {}], ['t/ai-key', { key: 'x' }]]) assert.equal((await N(p, b)).status, 403, p);
  const l = (await T('t/teachers')).body, id = l.find((t) => t.login === 'nodira').id;
  assert.ok(l.every((t) => !('pass' in t)));
  assert.equal((await T(`t/teachers/${l.find((t) => t.me).id}`, { action: 'delete' })).status, 400);
  await T(`t/teachers/${id}`, { action: 'block' });
  assert.equal((await N('t/home')).status, 401); assert.equal((await N('t/login', { login: 'nodira', password: 'nodiraparol' })).status, 403);
  await T(`t/teachers/${id}`, { action: 'unblock' });
  assert.equal((await N('t/login', { login: 'nodira', password: 'nodiraparol' })).status, 200);
  const r = await T(`t/teachers/${id}`, { action: 'reset' });
  assert.equal((await N('t/login', { login: 'nodira', password: 'nodiraparol' })).status, 403);
  assert.equal((await N('t/login', r.body)).status, 200);
  await T(`t/teachers/${id}`, { action: 'delete' });
  assert.equal((await N('t/login', r.body)).status, 403);
});

test('guruhni faqat ustoz ulaydi', async () => {
  const add = (id) => hook({ my_chat_member: { chat: { id: -100, type: 'supergroup', title: '4-A' }, from: { id }, old_chat_member: { status: 'left' }, new_chat_member: { status: 'member' } } });
  await add(3); assert.equal((await T('t/me')).body.group, null);
  const ask = calls.filter((c) => c.bot === 'teacher' && c.reply_markup?.inline_keyboard?.[0][0].callback_data === 'grp:-100');
  assert.equal(ask.length, 1); assert.equal(ask[0].chat_id, 1);
  assert.equal((await T('t/home')).body.pending_group.title, '4-A');
  await teacherHook({ callback_query: { id: 'c', from: { id: 3 }, data: 'grp:-100' } }); assert.equal((await T('t/me')).body.group, null);
  assert.equal((await T('t/group', { id: -999 })).status, 409);
  await teacherHook({ callback_query: { id: 'c', from: { id: 1 }, data: 'grp:-100' } }); assert.equal((await T('t/me')).body.group, '4-A');
  await hook({ my_chat_member: { chat: { id: -100, type: 'supergroup', title: '4-A' }, from: { id: 3 }, old_chat_member: { status: 'member' }, new_chat_member: { status: 'left' } } });
  assert.equal((await T('t/me')).body.group, null);
  await hook({ message: { chat: { id: -100, type: 'supergroup', title: '4-A' }, from: { id: 1087968824 }, text: '/guruh@testbot' } });
  assert.equal((await T('t/group', { id: -100 })).status, 200); assert.equal((await T('t/me')).body.group, '4-A');
  await hook({ message: { chat: { id: -200, type: 'group', title: 'Begona' }, from: { id: 3 }, text: '/guruh' } });
  assert.equal((await T('t/home')).body.pending_group, null, "ulangandan keyin begona guruh so'rovi bezovta qilmaydi");
  await add(1); assert.equal((await T('t/me')).body.group, '4-A');
});

test("ro'yxatdan o'tish va tasdiqlash", async () => {
  assert.equal((await P('register', { name: 'Aliyev Ali' })).status, 400);
  assert.equal((await P('register', { name: 'Aliyev Ali', adult: true, consent: true, ai_ok: true })).status, 200);
  kid = (await P('me')).body.children[0].id;
  assert.equal((await P(`child/${kid}`)).status, 403);
  await teacherHook({ callback_query: { id: 'c', from: { id: 3 }, data: `ok:${kid}` } });
  assert.equal((await P(`child/${kid}`)).status, 403);
  await teacherHook({ callback_query: { id: 'c', from: { id: 1 }, data: `ok:${kid}` } });
  assert.equal((await P(`child/${kid}`)).status, 200);
  assert.equal((await X(`child/${kid}`)).status, 404);
});

test("AI'siz: topshiriq, tekshirish, bo'shliq, mashq", async () => {
  assert.equal((await T('t/a', { mode: 'now', subject: 'Matematika', topic: 'M', questions: [], ...when() })).status, 400);
  calls.length = 0;
  const r = await T('t/a', { mode: 'now', subject: 'Matematika', topic: 'Misollar', questions: [C('11'), C('12', '6 + 4 = ?'), { type: 'short', text: '7 × 8', answer: '56', skill: "Ko'paytirish" }, { type: 'open', text: 'Masalani yeching' }], ...when() });
  assert.equal(r.status, 200); a1 = r.body.id;
  const g = calls.find((c) => c.chat_id === '-100'); assert.match(g.text, /Misollar/); assert.equal(g.bot, 'parent');
  const open = (await P(`child/${kid}/a/${a1}`)).body;
  assert.ok(open.questions.every((q) => !('answer' in q) && !('explanation' in q)), "javoblar oldindan ko'rinmasin");
  const ids = open.questions.map((q) => q.id);
  const sub = { answers: { [ids[0]]: { text: '10' }, [ids[1]]: { text: '9' }, [ids[2]]: { text: '56' }, [ids[3]]: { photo: jpg } } };
  assert.equal((await X(`child/${kid}/a/${a1}`, sub)).status, 404);
  const two = await Promise.all([P(`child/${kid}/a/${a1}`, sub), P(`child/${kid}/a/${a1}`, sub)]);
  assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]);
  const home = (await T('t/home')).body; assert.equal(home.review.length, 1);
  const s = (await T(`t/s/${home.review[0].id}`)).body;
  const ph = s.answers.find((x) => x.photo);
  assert.equal((await T(`t/photo/${ph.id}`)).status, 200); assert.equal((await P(`photo/${ph.id}`)).status, 200); assert.equal((await X(`photo/${ph.id}`)).status, 404);
  assert.equal((await T(`t/s/${s.id}`, { answers: [] })).status, 400);
  await T(`t/s/${s.id}`, { answers: s.answers.map((x) => ({ id: x.id, score: x.score ?? 1, comment: '' })), teacher_comment: 'Zo\'r' });
  const h = (await P(`child/${kid}`)).body;
  assert.equal(h.assignments[0].pct, 75); assert.equal(h.assignments[0].grade, 4);
  assert.deepEqual(h.gaps.map((x) => x.topic), ["Qo'shish"]);

  assert.equal((await X(`gap/${h.gaps[0].id}`, {})).status, 404);
  const p = (await P(`gap/${h.gaps[0].id}`, {})).body;
  assert.ok(p.questions.length >= 1 && p.questions.every((q) => !('answer' in q)));
  assert.equal((await P(`gap/${h.gaps[0].id}`, {})).body.id, p.id);
  const done = (await P(`practice/${p.id}`, { answers: p.questions.map(() => '10') })).body;
  assert.equal(done.passed, true);
  assert.equal((await P(`practice/${p.id}`, { answers: [] })).status, 409);
  const g2 = (await P(`child/${kid}`)).body.gaps[0]; assert.equal(g2.level, 1); assert.equal(g2.due, false);
});

test("ustoz xatoni tuzatsa, noto'g'ri bo'shliq yo'qoladi", async () => {
  const r = await T('t/a', { mode: 'now', subject: 'Rus tili', topic: 'T', questions: [{ type: 'short', text: 'a', answer: 'b', skill: 'Harf' }], ...when() });
  const q = (await P(`child/${kid}/a/${r.body.id}`)).body.questions[0].id;
  await P(`child/${kid}/a/${r.body.id}`, { answers: { [q]: { text: 'c' } } });
  const has = async () => (await P(`child/${kid}`)).body.gaps.some((g) => g.topic === 'Harf');
  assert.equal(await has(), true);
  const [{ id }] = await sql`select id from submissions where assignment_id = ${r.body.id}`;
  const s = (await T(`t/s/${id}`)).body;
  await T(`t/s/${id}`, { answers: [{ id: s.answers[0].id, score: 1, comment: '' }] });
  assert.equal(await has(), false);
});

test('AI rejimi: savol tuzish, baholash, xatoda navbat', async () => {
  ai.mode = 400; assert.equal((await T('t/ai-key', { key: 'yomon' })).status, 400);
  ai.mode = 'ok'; assert.equal((await T('t/ai-key', { key: 'yaxshi' })).status, 200);
  assert.ok(!JSON.stringify((await T('t/settings')).body).includes('yaxshi'), 'kalit qaytarilmasin');
  const g = await T('t/generate', { subject: 'Matematika', topic: 'Q', kinds: ['choice'], count: 5 });
  assert.equal(g.body.questions.length, 5);
  const mk = async () => {
    const r = await T('t/a', { mode: 'now', subject: 'Ona tili', topic: 'Insho', questions: [{ type: 'open', text: 'Qish haqida yozing' }], ...when() });
    const q = (await P(`child/${kid}/a/${r.body.id}`)).body.questions[0].id;
    const s = await P(`child/${kid}/a/${r.body.id}`, { answers: { [q]: { text: 'Qish keldi' } } });
    assert.equal(s.body.submission.status, 'ai', 'ota-ona tekshiruvni kutib qolmaydi');
    await wait(async () => (await sql`select ai_after < now() + interval '2 minutes' or status = 'done' ok from submissions where id = ${s.body.submission.id}`)[0].ok);
    return P(`child/${kid}/a/${r.body.id}`);
  };
  const ok = (await mk()).body; assert.equal(ok.submission.status, 'done'); assert.equal(ok.submission.grade, 3);
  assert.ok(!ai.prompts.join().includes('Aliyev'), "ism AI'ga ketmasin");
  ai.mode = 429; const w = (await mk()).body; assert.equal(w.submission.status, 'ai');
  ai.mode = 'ok'; assert.equal((await sql`select ai_tries n from submissions where id = ${w.submission.id}`)[0].n, 0, 'limit urinish hisoblanmaydi'); await sql`update submissions set ai_after = now()`; calls.length = 0; await cron();
  const [s] = await sql`select status from submissions where id = ${w.submission.id}`; assert.equal(s.status, 'done');
  assert.ok(calls.some((c) => c.chat_id === 2 && /tekshirildi/.test(c.text)));
  const gap = (await P(`child/${kid}`)).body.gaps.find((x) => x.topic === 'Insho');
  assert.equal((await P(`gap/${gap.id}`, {})).body.by_ai, true);
});

test('rozilik bermagan ota-ona ishi AI\'ga ketmaydi', async () => {
  await P('ai-consent', { ai_ok: false }); const n = ai.prompts.length;
  const r = await T('t/a', { mode: 'now', subject: 'Ona tili', topic: 'Xat', questions: [{ type: 'open', text: 'Xat' }], ...when() });
  const q = (await P(`child/${kid}/a/${r.body.id}`)).body.questions[0].id;
  const s = await P(`child/${kid}/a/${r.body.id}`, { answers: { [q]: { text: 'salom' } } });
  assert.equal(s.body.submission.status, 'teacher'); assert.equal(ai.prompts.length, n);
});

test('jadval: chiqarish, eslatma, hisobot, takrorlash bir martadan', async () => {
  const d = addDays(new Date(), 3), date = tkDate(d);
  const r = await T('t/a', { mode: 'plan', subject: 'Tarbiya', topic: 'Odob', questions: [C('1')], publish_date: date, publish_time: '09:00', due_date: date, due_time: '20:00' });
  assert.equal((await P(`child/${kid}/a/${r.body.id}`)).status, 404);
  await sql`update assignments set publish_at = now() where id = ${r.body.id}`;
  calls.length = 0; await cron(); await cron();
  assert.equal(calls.filter((c) => c.chat_id === '-100').length, 1);
  calls.length = 0; const at = (h) => new Date(`${date}T${h}:00+05:00`);
  await cron(at('18:30')); await cron(at('18:35'));
  assert.equal(calls.filter((c) => /topshirmadi/.test(c.text)).length, 1);
  assert.equal(calls.filter((c) => /takrorlash vaqti/.test(c.text)).length, 1);
  calls.length = 0; await cron(at('20:01')); await cron(at('20:06'));
  const rep = calls.filter((c) => /Kunlik hisobot/.test(c.text)); assert.equal(rep.length, 1); assert.equal(rep[0].bot, 'teacher'); assert.equal(rep[0].chat_id, 1); assert.match(rep[0].text, /Aliyev Ali/);
  calls.length = 0; assert.equal((await T('t/export', {})).status, 200); assert.equal(calls[0].method, 'sendDocument'); assert.equal(calls[0].bot, 'teacher');
  assert.equal((await T(`t/a/${a1}/delete`, {})).status, 200);
});

test('tahlil va haftalik hisobot', async () => {
  const mk = (subject, due, pub = due) => sql`insert into assignments ${sql({ subject, topic: 't', status: 'published', due_at: due, publish_at: pub })} returning id`.then((r) => r[0].id);
  await sql`delete from assignments`;
  await sql`update students set created_at = now() - interval '5 days'`;
  await sql`insert into students (name, parent_id, status) values ('Zokirov Vali', 2, 'active')`;
  await sql`update students set created_at = now() - interval '5 days' where name = 'Zokirov Vali'`;
  const at = (d) => addDays(new Date(), d);
  const [x, y] = [await mk('Matematika', at(-1)), await mk('Ona tili', at(-2))]; await mk('Matematika', at(-20)); await mk('Rus tili', at(2), at(0));
  await sql`insert into submissions ${sql([{ assignment_id: x, student_id: kid, status: 'done', pct: 80, grade: 4, late: true }, { assignment_id: y, student_id: kid, status: 'done', pct: 40, grade: 2, late: false }])}`;
  const s = (await T('t/stats/7')).body;
  assert.equal(s.kpi.waiting, 2); assert.equal(s.days.at(-1).expected, 2, 'bugun chiqqan topshiriq darrov ko\'rinadi');
  assert.equal(s.kpi.expected, 6); assert.equal(s.kpi.done, 2); assert.equal(s.kpi.rate, 33); assert.equal(s.kpi.avg, 60); assert.equal(s.kpi.late, 1);
  assert.equal(s.days.length, 7); assert.equal(s.days.reduce((a, d) => a + d.expected, 0), 6); assert.equal(s.days.at(-1).date, tkDate(new Date()));
  assert.deepEqual(s.attention.map((v) => [v.name, v.missed]), [['Zokirov Vali', 2]]);
  assert.equal(s.students.find((v) => v.id === kid).subjects['Ona tili'], 40);
  assert.equal(s.grades.find((g) => g.grade === 4).n, 1);
  assert.equal((await T('t/stats/30')).body.kpi.expected, 6, "sinfga qo'shilishdan oldingi topshiriq hisoblanmaydi");
  const cl = (await P(`child/${kid}/class`)).body; assert.equal(cl.mine, 60); assert.equal(cl.class, null, "kam o'quvchida sinf o'rtachasi yashirin");
  for (let i = 0; i < 5; i++) {
    const [o] = await sql`insert into students (name, parent_id, status) values (${`B${i}`}, 3, 'active') returning id`;
    await sql`insert into submissions ${sql({ assignment_id: x, student_id: o.id, status: 'done', pct: 70, grade: 3 })}`;
  }
  assert.equal((await P(`child/${kid}/class`)).body.class, 70); await sql`delete from students where name like 'B_'`;
  calls.length = 0; assert.equal((await T(`t/student/${kid}/report`, {})).status, 200);
  assert.equal(calls[0].chat_id, 2); assert.equal(calls[0].bot, 'parent'); assert.match(calls[0].text, /60%/);
  const sun = new Date(`${tkDate(at((7 - new Date(`${tkDate(new Date())}T12:00:00Z`).getUTCDay()) % 7))}T18:10:00+05:00`);
  calls.length = 0; await cron(sun); await cron(sun);
  assert.equal(calls.filter((c) => /Haftalik hisobot/.test(c.text)).length, 1);
  assert.equal((await T('t/logout', {})).status, 200); assert.equal((await T('t/me')).status, 401);
});

test("o'yin natijalari", async () => {
  const g = (game, score) => P(`child/${kid}/game`, { game, score });
  assert.deepEqual((await g('tez', 12)).body, { best: 12, record: true });
  assert.deepEqual((await g('tez', 7)).body, { best: 12, record: false });
  for (const [k, v] of [['yoq', 1], ['tez', -1], ['tez', 1e6], ['tez', 'x']]) assert.equal((await g(k, v)).status, 400);
  assert.equal((await X(`child/${kid}/game`, { game: 'tez', score: 5 })).status, 404);
  assert.deepEqual((await P(`child/${kid}/games`)).body, [{ game: 'tez', class: 12, best: 12 }]);
});

test("bot buyruqlari: /ai va /farzand", async () => {
  const say = (text) => hook({ message: { chat: { id: 2, type: 'private' }, from: { id: 2 }, text } });
  const before = (await P('me')).body.ai_ok; calls.length = 0;
  await say('/ai'); assert.equal((await P('me')).body.ai_ok, !before);
  await say('/farzand'); assert.match(calls.at(-1).reply_markup.inline_keyboard[0][0].web_app.url, /v=yangi/);
});

test("ustoz vositalari: eslatma, qayd, xabar, ketma-ket tekshirish", async () => {
  await sql`delete from login_attempts`;
  ses.token = (await T('t/login', { login: 'ona', password: 'yangiparol9' })).body.token; // oldingi sinov vaqtni surib, sessiyani tugatgan
  const [a] = await sql`insert into assignments (subject, topic, status, publish_at, due_at) values ('Matematika', '<Bo''lish>', 'published', now(), now() + interval '1 day') returning id`;
  await sql`insert into students (name, parent_id, status) values ('Kutayotgan', 3, 'pending')`;
  calls.length = 0;
  const one = (await T('t/remind', { student: kid, assignment: a.id })).body; assert.deepEqual(one, { sent: 1, wait: 0, failed: 0 });
  assert.equal(calls.length, 1); assert.equal(calls[0].chat_id, 2); assert.equal(calls[0].bot, 'parent'); assert.match(calls[0].text, /&lt;Bo'lish&gt;/);
  assert.equal((await T('t/remind', { student: kid, assignment: a.id })).body.wait, 1, '3 soat ichida qayta yuborilmaydi');
  assert.equal(calls.length, 1);
  await sql`insert into submissions (assignment_id, student_id, status) values (${a.id}, ${kid}, 'teacher')`;
  await sql`update students set nudged_at = null`;
  assert.equal((await T('t/remind', { student: kid, assignment: a.id })).body.sent, 0, 'topshirganga eslatma ketmaydi');

  await T(`t/student/${kid}`, { action: 'note', note: 'maxfiy qayd' });
  assert.equal((await T(`t/student/${kid}`)).body.note, 'maxfiy qayd');
  for (const path of ['me', `child/${kid}`, `child/${kid}/class`, `child/${kid}/a/${a.id}`]) assert.ok(!JSON.stringify((await P(path)).body).includes('maxfiy'), path);
  calls.length = 0;
  assert.equal((await T(`t/student/${kid}/message`, { text: ' ' })).status, 400);
  assert.equal((await T(`t/student/${kid}/message`, { text: 'Salom <b>' })).status, 200);
  assert.equal(calls[0].chat_id, 2); assert.match(calls[0].text, /Salom &lt;b&gt;/);
  assert.notEqual((await P(`t/student/${kid}/message`, { text: 'x' })).status, 200); assert.notEqual((await P('t/remind', {})).status, 200);

  const [o] = await sql`insert into students (name, parent_id, status) values ('Ikkinchi', 3, 'active') returning id`;
  const [w2] = await sql`insert into submissions (assignment_id, student_id, status) values (${a.id}, ${o.id}, 'teacher') returning id`;
  const [w1] = await sql`select id from submissions where assignment_id = ${a.id} and student_id = ${kid}`;
  assert.equal((await T(`t/s/${w1.id}`)).body.next, w2.id); assert.ok((await T(`t/s/${w2.id}`)).body.waiting >= 1);
  assert.equal(typeof (await T('t/home')).body.tomorrow, 'number'); assert.ok('avg' in (await T('t/stats/7')).body.prev);
});

test('sertifikat: yuborish, tarix, ota-onaga faqat yuborilgani', async () => {
  const c = { student: kid, template: 'qish', doc: 'Diplom', award: 'Matematika <1>', text: 'A\'lo bilimi uchun taqdirlanadi.', cls: '4-A', signer: 'Ona', date: '2026-12-28', place: 1, image: jpg };
  for (const x of [{ to: [] }, { to: ['parent'], image: '' }, { to: ['parent'], template: 'x' }, { to: ['parent'], place: 4 }, { to: ['parent'], text: ' ' }, { to: ['parent'], date: 'x' }]) assert.equal((await T('t/certs', { ...c, ...x })).status, 400, JSON.stringify(x));
  await sql`insert into settings values ('group_id', '-100') on conflict (bot_id, key) do update set value = '-100'`;
  calls.length = 0;
  const r = await T('t/certs', { ...c, to: ['group', 'parent', 'me'] }); assert.deepEqual(r.body.sent, { group: true, parent: true, me: true });
  const by = (m, bot) => calls.filter((x) => x.method === m && x.bot === bot).map((x) => x.raw);
  const ph = by('sendPhoto', 'parent'); assert.equal(ph.length, 2); assert.ok(ph.some((x) => x.includes('-100'))); assert.ok(ph.every((x) => x.includes('Matematika &lt;1&gt;') && x.includes('image/jpeg')));
  assert.equal(by('sendDocument', 'teacher').length, 1);
  const own = (await T('t/certs', { ...c, to: ['me'], award: 'Yashirin' })).body.id;
  const seen = (await P(`child/${kid}/certs`)).body; assert.equal(seen.length, 1); assert.equal(seen[0].place, 1); assert.ok(seen[0].name);
  assert.equal((await X(`child/${kid}/certs`)).status, 404); assert.notEqual((await P('t/certs', { ...c, to: ['group'] })).status, 200);
  assert.equal((await T(`t/certs/${own}/send`, { to: ['parent'], image: jpg })).body.sent.parent, true); assert.equal((await P(`child/${kid}/certs`)).body.length, 2);
  await T(`t/certs/${own}/delete`, {}); assert.equal((await T('t/certs')).body.length, 1);
});
