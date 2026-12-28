// Botlar reyestri: tokenlar, obuna holati va platforma sozlamalari.
import crypto from 'node:crypto';
import { sql, asPlatform } from './db.js';
import { tkDate } from './time.js';

const secret = (label) => crypto.createHmac('sha256', process.env.HOOK_SECRET).update(label).digest();
export const hookSecret = (label) => secret(`hook:${label}`).toString('hex');

// Tokenlar bazada shifrlangan turadi. Kalit HOOK_SECRET dan olinadi: uni almashtirsangiz, tokenlarni qayta kiritish kerak.
export function seal(text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', secret('tokens'), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
function open(box) {
  if (!box) return undefined;
  try {
    const b = Buffer.from(box, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', secret('tokens'), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { console.error("token ochilmadi: HOOK_SECRET o'zgarganmi?"); return undefined; }
}

const SECRET = ['admin_token', 'gemini_key'];
const DEFAULTS = { price: '0', trial_days: '14', grace_days: '3', auto_block: '1' };
const TTL = 20_000;
let cfg = { at: 0 };
export async function config() {
  if (Date.now() - cfg.at > TTL) {
    const rows = await asPlatform(() => sql`select key, value from platform`);
    cfg = { at: Date.now(), v: { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, SECRET.includes(r.key) ? open(r.value) : r.value])) } };
  }
  return cfg.v;
}
export async function setConfig(key, value) {
  await asPlatform(() => (value === '' || value === null
    ? sql`delete from platform where key = ${key}`
    : sql`insert into platform values (${key}, ${SECRET.includes(key) ? seal(value) : String(value)}) on conflict (key) do update set value = excluded.value`));
  cfg = { at: 0 };
}
// Panelga login va parol bilan kirgan Telegram akkauntlari. Har safar bazadan o'qiladi: kirish va chiqish darhol ishlasin
export const owners = async () => JSON.parse((await asPlatform(() => sql`select value from platform where key = 'owners'`))[0]?.value || '[]');
export const isOwner = async (id) => (await owners()).includes(id);

// left: obuna tugashiga necha kun qoldi (0 = bugun oxirgi kun, manfiy = o'tib ketgan, null = muddatsiz)
export function standing(b, c, today = tkDate()) {
  const left = b.paid_until ? Math.round((new Date(b.paid_until) - new Date(today)) / 864e5) : null;
  const lock = b.status === 'paused' ? 'paused' : left !== null && c.auto_block === '1' && left < -Number(c.grace_days) ? 'unpaid' : null;
  return { left, lock };
}
const hydrate = (row, c) => ({ ...row, parent_token: open(row.parent_token), teacher_token: open(row.teacher_token), ai_key: c.gemini_key, ...standing(row, c) });

const cache = new Map();
export const forget = (id) => cache.delete(id);
export async function loadBot(id) {
  const c = await config();
  let x = cache.get(id);
  if (!x || Date.now() - x.at > TTL) {
    const [row] = await asPlatform(() => sql`select *, paid_until::text from bots where id = ${id}`);
    x = { at: Date.now(), row: row || null };
    cache.set(id, x);
  }
  return x.row && hydrate(x.row, c);
}
export async function allBots() {
  const c = await config();
  return (await asPlatform(() => sql`select *, paid_until::text from bots order by id`)).map((r) => hydrate(r, c));
}
export const log = (bot_id, text) => asPlatform(() => sql`insert into events (bot_id, text) values (${bot_id}, ${text})`);
