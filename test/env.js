// Sinov muhiti: haqiqiy Postgres (TEST_DATABASE_URL), soxta Telegram va Gemini.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import postgres from 'postgres';

export const calls = [];
export const tgDead = new Set();
export const ai = { mode: 'ok', prompts: [] };
const listen = (fn) => new Promise((r) => { const s = http.createServer(fn).listen(0, '127.0.0.1', () => { s.unref(); r(`http://127.0.0.1:${s.address().port}`); }); });
const body = async (req) => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c).toString(); };

const telegram = await listen(async (req, res) => {
  const raw = await body(req);
  let data; try { data = JSON.parse(raw); } catch { data = { raw }; }
  calls.push({ method: req.url.split('/').pop(), bot: req.url.includes('/bot2:') ? 'teacher' : 'parent', token: req.url.split('/')[1].slice(3), ...data });
  const id = Number(req.url.slice(4).split(':')[0]);
  if (tgDead.has(id)) { res.statusCode = 401; return res.end(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' })); }
  if (req.url.endsWith('/getMe')) return res.end(JSON.stringify({ ok: true, result: { id, username: `bot${id}bot`, can_join_groups: true } }));
  return res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
});
const q = (i, type = 'choice') => ({ type, text: `${i} + 1 = ?`, options: type === 'choice' ? ['0', String(i + 1), '90', '91'] : [], answer: String(i + 1), explanation: 'Bittaga oshiramiz.', skill: "Qo'shish" });
const geminiUrl = await listen(async (req, res) => {
  const b = JSON.parse(await body(req)); const p = b.contents[0].parts.at(-1).text; ai.prompts.push(p);
  if (ai.mode !== 'ok') { res.statusCode = ai.mode; return res.end(JSON.stringify({ error: { message: 'x' } })); }
  const props = b.generationConfig.responseJsonSchema.properties;
  const out = props.ok ? { ok: true } : props.score ? { score: 60, comment: 'Yaxshi, lekin bitta xato bor.', readable: true }
    : { explanation: 'Qo\'shish shunday bajariladi.', questions: [1, 2, 3, 4, 5].map((i) => q(i, i > 3 ? 'short' : 'choice')) };
  return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }));
});

const admin = postgres(process.env.TEST_DATABASE_URL, { max: 1, onnotice() {} });
await admin.unsafe(`drop schema public cascade; create schema public;
do $$ declare r text; begin foreach r in array array['anon', 'authenticated', 'ustozai_app'] loop if not exists (select 1 from pg_roles where rolname = r) then execute 'create role ' || r; end if; end loop; end $$;
alter role ustozai_app login;` + ['schema', '002_teachers', '003_games', '004_teacher_tools', '005_certificates', '006_platform', '007_isolation', '008_activity', 'access'].map((f) => fs.readFileSync(new URL(`../db/${f}.sql`, import.meta.url), 'utf8')).join('\n'));
await admin.end();

Object.assign(process.env, {
  DATABASE_URL: Object.assign(new URL(process.env.TEST_DATABASE_URL), { username: 'ustozai_app' }).href, BOT_TOKEN: '1:test', BOT_USERNAME: 'testbot', APP_URL: 'https://app.test',
  HOOK_SECRET: 'hook', CRON_SECRET: 'cron', TELEGRAM_API: telegram, GEMINI_API: geminiUrl,
});
export const { handle } = await import('../api/index.js');
const db = await import('../lib/db.js');
export const { asBot, asPlatform, sql: appSql } = db;
export const bots = await import('../lib/bots.js');
const { cronAll } = await import('../lib/billing.js');
// Ilova cheklangan foydalanuvchi bilan ishlaydi, sinovning o'zi esa bazani to'g'ridan-to'g'ri (1-bot nomidan) ko'radi
export const sql = postgres(process.env.TEST_DATABASE_URL, { max: 3, onnotice() {}, idle_timeout: 1, connection: { 'app.bot': '1' }, types: { bigint: { to: 20, from: [20], serialize: String, parse: Number } } });
export const setSetting = (k, v) => asBot({ id: 1 }, () => db.setSetting(k, v));
export const cron = cronAll;
await sql`update bots set name = 'Asosiy', parent_tg = 1, parent_username = 'testbot', parent_token = ${bots.seal('1:test')}, teacher_tg = 2, teacher_username = 'ustozbot', teacher_token = ${bots.seal('2:test')} where id = 1`;

export function initData(id, first_name, when = Date.now(), token = '1:test') {
  const p = { auth_date: String(Math.floor(when / 1000)), user: JSON.stringify({ id, first_name }) };
  const str = Object.entries(p).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({ ...p, hash: crypto.createHmac('sha256', key).update(str).digest('hex') }).toString();
}
const { hashPass } = await import('../lib/auth.js');
export const addTeacher = async (login, pass, is_admin, must_change = false) => sql`insert into teachers (login, name, pass, is_admin, must_change) values (${login}, ${login}, ${await hashPass(pass)}, ${is_admin}, ${must_change})`;
export const as = (id, name = `U${id}`, session, b = { id: 1, parent: '1:test', teacher: '2:test' }) => async (path, data) => {
  const token = path.startsWith('a/') ? '3:admin' : path.startsWith('t/') ? b.teacher : b.parent;
  const r = await handle(new Request(`https://app.test/api/${path}`, { method: data ? 'POST' : 'GET', headers: { 'x-init-data': initData(id, name, Date.now(), token), 'x-session': session?.token || '', 'x-bot': String(b.id) }, body: data && JSON.stringify(data) }));
  return { status: r.status, body: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.arrayBuffer() };
};
export const hook = (u, secret = 'hook', path = 'hook') => handle(new Request(`https://app.test/api/${path}`, { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify(u) }));
export const teacherHook = (u) => hook(u, 'hook', 'hook/ustoz');
