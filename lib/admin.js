// Egasining paneli: botlar, statistika, to'lovlar, sozlamalar. O'quvchilarning ismi va ishlari bu yerga chiqmaydi, faqat sonlar.
import { sql, asBot, asPlatform, setSetting } from './db.js';
import { allBots, config, setConfig, forget, loadBot, log, seal, hookSecret, isOwner, owners } from './bots.js';
import { tg, send, sendEach, appUrl, botUrl, adminButton, esc } from './telegram.js';
import { addPayment, decide, som } from './billing.js';
import { tellTeachers } from './work.js';
import { hashPass, checkPass, makePass } from './auth.js';
import { bad, txt, int, loginName, checkKey, HttpError, image } from './routes.js';
import { isDate } from './time.js';

const num = (v, max, what) => { const n = Number(v); return v !== '' && v !== null && v !== undefined && Number.isInteger(n) && n >= 0 && n <= max ? n : bad(`${what}: to'g'ri son yozing`); };
const WHO = { parent: "Ota-onalar boti", teacher: "O'qituvchi boti" };

// Kirgan akkaunt eslab qolinadi (Telegram imzosi uning o'zi ekanini isbotlaydi). Parol almashsa, boshqa hamma akkaunt chiqariladi
export async function adminLogin(tg_id, b) {
  // Avval urinish yoziladi, keyin sanaladi: parallel so'rovlar cheklovni aylanib o'tolmaydi
  await sql`insert into login_attempts (bot_id, tg_id, login) values (1, ${tg_id}, ':admin')`;
  const [n] = await sql`select count(*) filter (where tg_id = ${tg_id} and created_at > now() - interval '15 minutes')::int mine, count(*)::int same
    from login_attempts where login = ':admin' and created_at > now() - interval '1 hour'`;
  if (n.mine > 5 || n.same > 50) bad("Juda ko'p urinish bo'ldi. 15 daqiqadan keyin qayta kiring.", 429);
  const { admin_login, admin_pass } = await credentials();
  const ok = admin_pass && await checkPass(String(b.password ?? '').slice(0, 100), admin_pass);
  if (!ok || txt(b.login, 30).toLowerCase() !== admin_login) bad("Login yoki parol noto'g'ri", 403);
  await sql`delete from login_attempts where login = ':admin' and tg_id = ${tg_id}`;
  await setConfig('owners', JSON.stringify([...new Set([...await owners(), tg_id])]));
  return { ok: true };
}
const credentials = async () => Object.fromEntries((await sql`select key, value from platform where key in ('admin_login', 'admin_pass')`).map((r) => [r.key, r.value]));

async function checkToken(kind, raw, own = 0) {
  const token = String(raw ?? '').trim();
  if (!/^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(token)) bad(`${WHO[kind]} tokeni noto'g'ri ko'chirilgan. BotFather bergan tokenni to'liq nusxalang.`);
  let me;
  try { me = await tg('getMe', {}, { token }); } catch (e) {
    bad(e.code === 401 || e.code === 404 ? `${WHO[kind]} tokenini Telegram qabul qilmadi. BotFather'dan tokenni qayta oling.` : "Telegram javob bermadi. Birozdan keyin qayta urinib ko'ring.");
  }
  const [busy] = await sql`select name from bots where (parent_tg = ${me.id} or teacher_tg = ${me.id}) and id <> ${own}`;
  if (busy) bad(`@${me.username} allaqachon «${busy.name}» uchun ishlatilgan`, 409);
  if (token === (await config()).admin_token) bad("Bu admin botining tokeni. O'qituvchi uchun boshqa bot oching.", 409);
  return { token, id: me.id, username: me.username, groups: me.can_join_groups !== false };
}

const LOOK = {
  parent: {
    path: '', menu: 'Ilova', short: 'Ota-onalar uchun: kunlik topshiriqlar, baholar va qiyin mavzular ustida mashq',
    about: "Salom, men Bilimdonman!\n\nFarzandingiz bilan birga kunlik topshiriqlarni bajarasiz, baho va izohni ko'rasiz, qiyin mavzularni qayta mashq qilasiz.\n\nBoshlash uchun Start tugmasini bosing.",
  },
  teacher: {
    path: 'ustoz/', menu: 'Jurnal', short: 'Ustozlar uchun: topshiriq tuzish, tekshirish, tahlil va hisobotlar. Login bilan kiriladi',
    about: 'Sinf jurnali, topshiriqlar, tahlil va hisobotlar shu yerda.\n\nIlovaga faqat login va parol bilan kiriladi. Boshlash uchun Start tugmasini bosing.',
  },
};
// Telegram tomonini sozlaydi: xabarlar manzili, ilova tugmasi, buyruq va tavsiflar. Qayta ishlatsa ham zarari yo'q
export async function install(b, kinds = ['parent', 'teacher']) {
  const errors = [];
  await Promise.all(kinds.map(async (k) => {
    const l = LOOK[k], to = { token: b[`${k}_token`] };
    try {
      await tg('setWebhook', { url: `${appUrl()}/api/hook/${b.id}/${k === 'parent' ? 'parent' : 'ustoz'}`, secret_token: hookSecret(`${b.id}:${k}`), allowed_updates: ['message', 'callback_query', 'my_chat_member'] }, to);
      await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: l.menu, web_app: { url: botUrl(l.path, b.id) } } }, to);
    } catch (e) { errors.push(`${WHO[k]}: ${e.message}`); return; }
    // Bular bezak: chiqmasa ham bot ishlaydi
    for (const [m, x] of [['setMyCommands', { commands: [{ command: 'start', description: 'Ilovani ochish' }] }], ['setMyDescription', { description: l.about }], ['setMyShortDescription', { short_description: l.short }]]) {
      await tg(m, x, to).catch((e) => console.error(m, e.message));
    }
  }));
  const problem = errors.length ? `O'rnatish tugamadi. ${errors.join('; ')}`.slice(0, 300) : null;
  await asPlatform(() => sql`update bots set problem = ${problem} where id = ${b.id}`);
  forget(b.id);
  return problem;
}

const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
export const loginOf = (name) => {
  const w = [...name.toLowerCase().split(/\s+/)[0]].map((c) => CYR[c] ?? c).join('').replace(/[^a-z0-9]/g, '').slice(0, 20);
  return w.length >= 3 ? w : 'ustoz';
};

const TODAY = sql`(now() at time zone 'Asia/Tashkent')::date`;
// O'qituvchi ishlagan kunlar. Kirish yozilmagan eski kunlar topshiriq va sertifikat sanasidan olinadi
const acts = sql`(select bot_id, day from teacher_days union select bot_id, (created_at at time zone 'Asia/Tashkent')::date from assignments union select bot_id, (created_at at time zone 'Asia/Tashkent')::date from certificates)`;
const busyDays = (n) => sql`select to_char(${TODAY} - i, 'YYYY-MM-DD') as date, (select count(distinct a.bot_id)::int from ${acts} a where a.day = ${TODAY} - i) n from generate_series(0, ${n - 1}) i order by i desc`;
const features = async (n, id = null) => {
  const only = sql`(${id}::bigint is null or bot_id = ${id})`;
  return sql`select key, sum(n)::int n, count(distinct bot_id)::int bots from (
      select bot_id, key, value::int n from teacher_days, jsonb_each_text(used) where key not in ('topshiriq', 'sertifikat') and day > ${TODAY} - ${n}::int and ${only}
      union all select bot_id, 'topshiriq', count(*)::int from assignments where ${active(n)} and ${only} group by bot_id
      union all select bot_id, 'sertifikat', count(*)::int from certificates where ${active(n)} and ${only} group by bot_id) x group by key order by n desc`;
};
const active = (d) => sql`created_at > now() - ${d} * interval '1 day'`;
async function overview() {
  const c = await config(), rows = await allBots();
  const by = new Map((await sql`select b.id,
      (select count(*)::int from students s where s.bot_id = b.id and s.status = 'active') pupils,
      (select count(*)::int from users u where u.bot_id = b.id and u.consent_at is not null) parents,
      (select count(*)::int from users u where u.bot_id = b.id and u.seen_at > now() - interval '7 days') parents_now,
      (select count(distinct a.day)::int from ${acts} a where a.bot_id = b.id and a.day > ${TODAY} - 7) days,
      greatest((select max(last_at) from teacher_days d where d.bot_id = b.id), (select max(created_at) from assignments a where a.bot_id = b.id), (select max(created_at) from certificates c where c.bot_id = b.id)) seen,
      exists(select 1 from assignments a where a.bot_id = b.id and a.status = 'published') started,
      (select value from settings s where s.bot_id = b.id and key = 'class_name') class_name,
      exists(select 1 from settings s where s.bot_id = b.id and key = 'group_id') has_group,
      exists(select 1 from teachers t where t.bot_id = b.id and t.is_admin and not t.must_change) entered,
      (select count(*)::int from payments p where p.bot_id = b.id and p.status = 'paid') paid from bots b`).map((r) => [r.id, r]));
  // Tokenlar hech qachon brauzerga chiqmaydi
  return rows.map(({ parent_token, teacher_token, ai_key, ...b }) => {
    const x = by.get(b.id) || {};
    const state = b.lock || (b.left === null ? 'free' : b.left < 0 ? 'late' : !x.paid ? 'trial' : 'active');
    // O'qituvchining holati: oxirgi marta qachon kirganiga qarab
    const quiet = x.seen ? Math.floor((Date.now() - x.seen) / 864e5) : null, mood = !x.entered ? 'new' : quiet === null || quiet > 7 ? 'gone' : quiet > 3 ? 'slow' : 'live';
    return { ...b, ...x, state, quiet, mood, grace: Number(c.grace_days) };
  });
}
const pick = async (id) => (await loadBot(int(id))) || bad('Bot topilmadi', 404);
const months = (n) => sql`with m as (select date_trunc('month', now() at time zone 'Asia/Tashkent') - i * interval '1 month' m from generate_series(0, ${n - 1}) i)
  select to_char(m.m, 'YYYY-MM') as month, coalesce(sum(p.amount), 0)::bigint as sum, count(p.id)::int as n from m
  left join payments p on p.status = 'paid' and date_trunc('month', p.decided_at at time zone 'Asia/Tashkent') = m.m group by m.m order by m.m`;

const fields = (b) => {
  const name = txt(b.name, 60).replace(/\s+/g, ' ');
  if (name.length < 3) bad("O'qituvchining ism-familiyasini yozing");
  return { name, school: txt(b.school, 80), phone: txt(b.phone, 30), note: txt(b.note, 300), price: num(b.price, 100_000_000, 'Oylik narx') };
};

const admin = {
  async 'GET a/me'() { return { login: (await credentials()).admin_login }; },
  async 'POST a/logout'(b, me) { await setConfig('owners', JSON.stringify((await owners()).filter((x) => x !== me))); return { ok: true }; },
  async 'POST a/access'(b, me) {
    const { admin_pass } = await credentials(), login = loginName(b.login), next = String(b.next ?? '');
    if (!(await checkPass(String(b.old ?? '').slice(0, 100), admin_pass))) bad("Hozirgi parol noto'g'ri", 403);
    if (next && (next.length < 8 || next.length > 100)) bad("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
    await setConfig('admin_login', login);
    if (next) { await setConfig('admin_pass', await hashPass(next)); await setConfig('owners', JSON.stringify([me])); }
    return { ok: true };
  },
  async 'GET a/home'() {
    const [bots, money, days, pending, events, [disk], c] = await Promise.all([overview(), months(6), busyDays(14),
      sql`select p.id, p.amount, p.months, p.created_at, b.name from payments p join bots b on b.id = p.bot_id where p.status = 'pending' order by p.id`,
      sql`select e.text, e.created_at, b.name from events e left join bots b on b.id = e.bot_id order by e.id desc limit 8`,
      sql`select pg_database_size(current_database())::bigint size`, config()]);
    return { bots, money, days, pending, events, disk: disk.size, setup: { price: Number(c.price) > 0, card: !!c.card, ai: !!c.gemini_key } };
  },
  'GET a/bots': overview,
  async 'GET a/bots/:id'(b, id) {
    const x = (await overview()).find((v) => v.id === int(id));
    if (!x) bad('Bot topilmadi', 404);
    const [[t], payments, visits, used, [n]] = await Promise.all([
      sql`select login, must_change from teachers where bot_id = ${x.id} and is_admin order by id limit 1`,
      sql`select id, months, amount, status, method, note, until::text, created_at, receipt is not null as has_receipt from payments where bot_id = ${x.id} order by id desc limit 24`,
      sql`select to_char(${TODAY} - i, 'YYYY-MM-DD') as date, greatest(coalesce((select sum(visits) from teacher_days where bot_id = ${x.id} and day = ${TODAY} - i), 0), exists(select 1 from ${acts} a where a.bot_id = ${x.id} and a.day = ${TODAY} - i)::int)::int n
        from generate_series(0, 29) i order by i desc`, features(30, x.id),
      sql`select (select count(*)::int from assignments where bot_id = ${x.id}) assignments, (select count(*)::int from teachers where bot_id = ${x.id} and active) teachers`]);
    return { ...x, login: t?.login, payments, visits, used, totals: n };
  },
  async 'POST a/bots'(b) {
    const v = fields(b), days = num(b.trial, 365, 'Sinov kunlari'), cls = txt(b.class_name, 40) || '4-sinf';
    if (!v.school) bad('Maktabini yozing');
    const [p, t] = [await checkToken('parent', b.parent_token), await checkToken('teacher', b.teacher_token)];
    if (p.id === t.id) bad("Ikkala maydonga bitta botning tokeni yozilgan. Ota-onalar va o'qituvchi uchun alohida bot kerak.");
    const [{ id }] = await sql`insert into bots ${sql({ ...v, parent_tg: p.id, parent_username: p.username, parent_token: seal(p.token), teacher_tg: t.id, teacher_username: t.username, teacher_token: seal(t.token) })}
      on conflict do nothing returning id`.then((r) => (r.length ? r : bad('Bu bot allaqachon qo\'shilgan', 409)));
    const login = loginOf(v.name), password = makePass();
    try {
      // Narx 0 bo'lsa, muddatsiz bepul
      if (v.price) await sql`update bots set paid_until = (now() at time zone 'Asia/Tashkent')::date + ${days}::int where id = ${id}`;
      await asBot({ id }, async () => {
        await setSetting('class_name', cls);
        await sql`insert into teachers (login, name, pass, is_admin) values (${login}, ${v.name}, ${await hashPass(password)}, true)`;
      });
    } catch (e) { await sql`delete from bots where id = ${id}`; throw e; }
    const problem = await install({ id, parent_token: p.token, teacher_token: t.token });
    await log(id, 'Yangi bot ochildi');
    return { id, name: v.name, login, password, problem, parent: p.username, teacher: t.username, groups: p.groups };
  },
  async 'POST a/bots/:id'(b, id) {
    const x = await pick(id), v = fields(b), until = b.paid_until || null;
    if (until && !isDate(until)) bad("Sanani to'g'ri tanlang");
    if (v.price && !until) bad("Pullik bot uchun obuna tugash sanasini tanlang. Bepul qilish uchun narxni 0 qiling.");
    await sql`update bots set ${sql({ ...v, paid_until: v.price ? until : null })} where id = ${x.id}`;
    forget(x.id);
    return { ok: true };
  },
  async 'POST a/bots/:id/status'(b, id) {
    const x = await pick(id), on = b.on === true;
    await sql`update bots set status = ${on ? 'active' : 'paused'} where id = ${x.id}`;
    forget(x.id);
    await log(x.id, on ? 'Bot qayta yoqildi' : "Bot to'xtatildi");
    return { ok: true };
  },
  async 'POST a/bots/:id/token'(b, id) {
    const x = await pick(id), k = b.kind === 'teacher' ? 'teacher' : b.kind === 'parent' ? 'parent' : bad("Noto'g'ri so'rov");
    const t = await checkToken(k, b.token, x.id);
    if (t.id === x[`${k === 'parent' ? 'teacher' : 'parent'}_tg`]) bad("Ikkala bot uchun bitta token bo'lmaydi");
    await sql`update bots set ${sql({ [`${k}_tg`]: t.id, [`${k}_username`]: t.username, [`${k}_token`]: seal(t.token) })} where id = ${x.id}`;
    const problem = await install({ ...x, [`${k}_token`]: t.token }, [k]);
    await log(x.id, `${WHO[k]} tokeni almashtirildi`);
    return { problem, username: t.username };
  },
  async 'POST a/bots/:id/install'(b, id) { return { problem: await install(await pick(id)) }; },
  async 'POST a/bots/:id/check'(b, id) {
    const x = await pick(id);
    return Promise.all(['parent', 'teacher'].map(async (k) => {
      try {
        const w = await tg('getWebhookInfo', {}, { token: x[`${k}_token`] });
        const fresh = w.last_error_date && Date.now() / 1000 - w.last_error_date < 3600;
        return { who: WHO[k], ok: !!w.url?.startsWith(`${appUrl()}/api/hook`) && !fresh, text: !w.url?.startsWith(`${appUrl()}/api/hook`) ? "ulanish uzilgan. «Qayta o'rnatish» tugmasini bosing" : fresh ? `oxirgi soatda xato: ${w.last_error_message}` : 'ishlayapti' };
      } catch (e) { return { who: WHO[k], ok: false, text: e.code === 401 || e.code === 404 ? 'token ishlamayapti' : 'Telegram javob bermadi' }; }
    }));
  },
  async 'POST a/bots/:id/password'(b, id) {
    const x = await pick(id), password = makePass();
    const [t] = await sql`select id, login from teachers where bot_id = ${x.id} and is_admin order by id limit 1`;
    if (!t) bad("Bu botda bosh ustoz yo'q", 404);
    await sql`update teachers set pass = ${await hashPass(password)}, must_change = true, active = true where id = ${t.id}`;
    await sql`delete from sessions where teacher_id = ${t.id}`;
    await log(x.id, 'Bosh ustozga yangi parol berildi');
    return { id: x.id, name: x.name, login: t.login, password, parent: x.parent_username, teacher: x.teacher_username, reset: true };
  },
  async 'POST a/bots/:id/message'(b, id) {
    const x = await pick(id), text = txt(b.text, 2000) || bad('Matnni yozing');
    if (!(await asBot(x, () => tellTeachers(`✉️ <b>Administratordan</b>\n\n${esc(text)}`, undefined, true)))) bad("Yetmadi: o'qituvchi hali ilovaga kirmagan yoki botni to'xtatgan", 409);
    return { ok: true };
  },
  async 'POST a/bots/:id/delete'(b, id) {
    const x = await pick(id);
    if (x.home) bad("Asosiy botni o'chirib bo'lmaydi", 409);
    if (txt(b.name, 60) !== x.name) bad("Tasdiqlash uchun o'qituvchi ismini aynan yozing");
    for (const k of ['parent', 'teacher']) await tg('deleteWebhook', {}, { token: x[`${k}_token`] }).catch(() => {});
    await sql`delete from bots where id = ${x.id}`;
    forget(x.id);
    await log(null, `«${x.name}» boti o'chirildi`);
    return { ok: true };
  },
  async 'POST a/announce'(b) {
    const text = txt(b.text, 2000) || bad('Matnni yozing');
    const list = (await allBots()).filter((x) => x.status === 'active');
    const got = await sendEach(list, (x) => asBot(x, () => tellTeachers(`📢 <b>Yangilik</b>\n\n${esc(text)}`, undefined, true)));
    return { sent: got.filter(Boolean).length, total: list.length };
  },
  async 'GET a/stats/:id'(b, id) {
    const n = [7, 14, 30].includes(Number(id)) ? Number(id) : 7;
    const [bots, days, used, rows, [k]] = await Promise.all([overview(), busyDays(n), features(n),
      sql`select b.id, (select count(distinct a.day)::int from ${acts} a where a.bot_id = b.id and a.day > ${TODAY} - ${n}::int) days, (select coalesce(sum(visits), 0)::int from teacher_days d where d.bot_id = b.id and d.day > ${TODAY} - ${n}::int) visits,
        exists(select 1 from ${acts} a where a.bot_id = b.id and a.day <= ${TODAY} - ${n}::int and a.day > ${TODAY} - ${2 * n}::int) before, (select count(*)::int from assignments a where a.bot_id = b.id and a.${active(n)}) assignments from bots b`,
      sql`select (select coalesce(sum(amount), 0)::bigint from payments where status = 'paid' and decided_at > now() - ${n} * interval '1 day') money,
        (select count(*)::int from users where seen_at > now() - ${n} * interval '1 day') parents_now`]);
    const by = new Map(rows.map((r) => [r.id, r])), list = bots.map((x) => ({ id: x.id, name: x.name, school: x.school, seen: x.seen, quiet: x.quiet, mood: x.mood, lock: x.lock, ...by.get(x.id) }));
    // Sinovdan o'tganlar: to'lagan yoki sinov muddati tugagan pullik botlar
    const sold = bots.filter((x) => x.price > 0), done = sold.filter((x) => x.paid || x.left < 0);
    return { days, used, kpi: { ...k, busy: list.filter((x) => x.days).length, busy_before: list.filter((x) => x.before).length, fresh: bots.filter((x) => Date.now() - x.created_at < n * 864e5).length,
      stopped: bots.filter((x) => x.lock).length, tried: done.length, bought: done.filter((x) => x.paid).length, parents: bots.reduce((a, x) => a + x.parents, 0) },
    funnel: [["Bot ochilgan", bots], ["O'qituvchi kirgan", bots.filter((x) => x.entered)], ['Guruh ulangan', bots.filter((x) => x.has_group)], ["Ota-onalar qo'shilgan", bots.filter((x) => x.parents)], ['Topshiriq chiqarilgan', bots.filter((x) => x.started)], ["Obuna to'lagan", bots.filter((x) => x.paid)]].map(([t, l]) => [t, l.length]),
    bots: list.sort((a, z) => z.days - a.days || z.visits - a.visits || z.assignments - a.assignments) };
  },
  async 'GET a/payments'() {
    const [bots, money, list] = await Promise.all([overview(), months(6), sql`select p.id, p.bot_id, p.months, p.amount, p.status, p.method, p.note, p.until::text, p.created_at, p.receipt is not null as has_receipt, b.name
      from payments p join bots b on b.id = p.bot_id order by (p.status = 'pending') desc, p.id desc limit 100`]);
    return { bots: bots.filter((b) => b.price > 0), money, list };
  },
  async 'POST a/payments'(b) {
    const x = await pick(b.bot), m = num(b.months, 24, 'Oylar soni') || bad('Kamida 1 oy');
    if (!x.price) bad("Bu bot bepul. Avval bot sahifasida narx qo'ying.");
    return addPayment({ bot_id: x.id, months: m, amount: num(b.amount, 1_000_000_000, 'Summa'), method: ['naqd', 'karta', 'click', 'payme'].includes(b.method) ? b.method : 'karta', note: txt(b.note, 200) });
  },
  async 'POST a/payments/:id'(b, id) {
    const p = await decide(int(id), b.ok === true);
    if (!p) bad("Bu to'lov allaqachon ko'rib chiqilgan", 409);
    return p;
  },
  async 'GET a/receipt/:id'(b, id) {
    const [p] = await sql`select receipt from payments where id = ${int(id)}`;
    if (!p?.receipt) bad('Chek topilmadi', 404);
    return new Response(p.receipt, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } });
  },
  async 'GET a/settings'() {
    const c = await config();
    return { price: c.price, trial_days: c.trial_days, grace_days: c.grace_days, auto_block: c.auto_block === '1', card: c.card || '', holder: c.holder || '', support: c.support || '', ai: !!c.gemini_key };
  },
  async 'POST a/settings'(b) {
    const support = txt(b.support, 40).replace(/^(https:\/\/t\.me\/|@)/, '');
    if (support && !/^\w{4,32}$/.test(support)) bad("Telegram manzilini @ism ko'rinishida yozing");
    const v = {
      price: num(b.price, 100_000_000, 'Oylik narx'), trial_days: num(b.trial_days, 365, 'Sinov kunlari'), grace_days: num(b.grace_days, 60, "Qo'shimcha kunlar"),
      auto_block: b.auto_block ? '1' : '0', card: txt(b.card, 40), holder: txt(b.holder, 60), support,
    };
    for (const [k, x] of Object.entries(v)) await setConfig(k, x);
    return { ok: true };
  },
  async 'POST a/ai-key'(b) {
    const key = txt(b.key, 300);
    if (key) await checkKey(key);
    await setConfig('gemini_key', key);
    return { ok: true };
  },
};

export async function adminRoute(me, method, path, body) {
  const ids = [], key = `${method} ${path.split('/').map((p) => (/^\d+$/.test(p) ? (ids.push(p), ':id') : p)).join('/')}`;
  if (!Object.hasOwn(admin, key)) throw new HttpError(404, 'Topilmadi');
  return admin[key](body, ...ids, me);
}

export async function onAdminUpdate(u) {
  const c = await config();
  if (u.callback_query) {
    const q = u.callback_query, m = /^pay:(ok|no):(\d+)$/.exec(q.data || '');
    let text = "Bu tugma faqat bot egasi uchun";
    if (m && await isOwner(q.from.id)) {
      const p = await decide(Number(m[2]), m[1] === 'ok');
      text = !p ? "Bu to'lov allaqachon ko'rib chiqilgan" : m[1] === 'ok' ? `Tasdiqlandi: ${som(p.amount)}` : 'Rad etildi';
      if (q.message) await tg('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id }, 'admin').catch(() => {});
    }
    await tg('answerCallbackQuery', { callback_query_id: q.id, text }, 'admin').catch(() => {});
    return;
  }
  const msg = u.message;
  if (msg?.chat.type !== 'private') return;
  if (await isOwner(msg.from.id)) await send(msg.chat.id, "Assalomu alaykum! Bu sizning boshqaruv panelingiz: botlar, obunalar va to'lovlar shu yerda.", adminButton('Panelni ochish'), 'admin');
  else await send(msg.chat.id, `Bu boshqaruv paneli, login va parol bilan kiriladi.${c.support ? ` Sinfingiz uchun shunday bot kerak bo'lsa, @${esc(c.support)} ga yozing.` : ''}`, adminButton('Kirish'), 'admin');
}
