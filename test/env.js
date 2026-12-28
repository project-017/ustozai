// Sinov muhiti: haqiqiy Postgres (TEST_DATABASE_URL), soxta Telegram va Gemini.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import postgres from 'postgres';

export const calls = [];
export const ai = { mode: 'ok', prompts: [] };
const listen = (fn) => new Promise((r) => { const s = http.createServer(fn).listen(0, '127.0.0.1', () => { s.unref(); r(`http://127.0.0.1:${s.address().port}`); }); });
const body = async (req) => { const c = []; for await (const x of req) c.push(x); return Buffer.concat(c).toString(); };

const telegram = await listen(async (req, res) => {
  const raw = await body(req);
  let data; try { data = JSON.parse(raw); } catch { data = { raw }; }
  calls.push({ method: req.url.split('/').pop(), bot: req.url.includes('/bot2:') ? 'teacher' : 'parent', ...data });
  res.end(JSON.stringify({ ok: true, result: { message_id: calls.length } }));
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
await admin.unsafe('drop schema public cascade; create schema public;' + ['schema', '002_teachers', '003_games', '004_teacher_tools', '005_certificates'].map((f) => fs.readFileSync(new URL(`../db/${f}.sql`, import.meta.url), 'utf8')).join('\n'));
await admin.end();

Object.assign(process.env, {
  DATABASE_URL: process.env.TEST_DATABASE_URL, BOT_TOKEN: '1:test', BOT_USERNAME: 'testbot', TEACHER_BOT_TOKEN: '2:test', APP_URL: 'https://app.test',
  HOOK_SECRET: 'hook', CRON_SECRET: 'cron', TELEGRAM_API: telegram, GEMINI_API: geminiUrl,
});
export const { handle } = await import('../api/index.js');
export const { sql, setSetting } = await import('../lib/db.js');
export const { cron } = await import('../lib/work.js');

export function initData(id, first_name, when = Date.now(), token = process.env.BOT_TOKEN) {
  const p = { auth_date: String(Math.floor(when / 1000)), user: JSON.stringify({ id, first_name }) };
  const str = Object.entries(p).map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({ ...p, hash: crypto.createHmac('sha256', key).update(str).digest('hex') }).toString();
}
const { hashPass } = await import('../lib/auth.js');
export const addTeacher = async (login, pass, is_admin, must_change = false) => sql`insert into teachers (login, name, pass, is_admin, must_change) values (${login}, ${login}, ${await hashPass(pass)}, ${is_admin}, ${must_change})`;
export const as = (id, name = `U${id}`, session) => async (path, data) => {
  const token = path.startsWith('t/') ? process.env.TEACHER_BOT_TOKEN : process.env.BOT_TOKEN;
  const r = await handle(new Request(`https://app.test/api/${path}`, { method: data ? 'POST' : 'GET', headers: { 'x-init-data': initData(id, name, Date.now(), token), 'x-session': session?.token || '' }, body: data && JSON.stringify(data) }));
  return { status: r.status, body: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.arrayBuffer() };
};
export const hook = (u, secret = 'hook', path = 'hook') => handle(new Request(`https://app.test/api/${path}`, { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify(u) }));
export const teacherHook = (u) => hook(u, 'hook', 'hook/ustoz');
