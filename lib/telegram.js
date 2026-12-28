import crypto from 'node:crypto';
import { bot } from './db.js';
import { config } from './bots.js';

const BASE = process.env.TELEGRAM_API || 'https://api.telegram.org';
// Vercel asosiy domenni o'zi beradi; APP_URL faqat boshqa manzil kerak bo'lsa
export const appUrl = () => process.env.APP_URL || `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
export const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

// 'parent' va 'teacher' tokeni joriy botdan, 'admin' tokeni platforma sozlamasidan olinadi. { token } berilsa, aynan o'sha.
export const botToken = async (kind) => kind.token ?? (kind === 'admin' ? (await config()).admin_token : bot()?.[`${kind}_token`]) ?? '';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
// Telegram sekundiga ~30 ta xabar qabul qiladi: ko'p kishiga 20 tadan, sekundlab yuboriladi
export async function sendEach(list, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += 20) {
    if (i) await sleep(1000);
    out.push(...await Promise.all(list.slice(i, i + 20).map(fn)));
  }
  return out;
}

export async function tg(method, body, kind = 'parent', retry = true) {
  const isForm = body instanceof FormData;
  const res = await fetch(`${BASE}/bot${await botToken(kind)}/${method}`, {
    method: 'POST',
    headers: isForm ? undefined : { 'content-type': 'application/json' },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const j = await res.json();
  const wait = j.parameters?.retry_after;
  if (retry && j.error_code === 429 && wait <= 15) {
    await sleep(wait * 1000 + 200);
    return tg(method, body, kind, false);
  }
  if (!j.ok) throw Object.assign(new Error(`Telegram ${method}: ${j.description}`), { code: j.error_code });
  return j.result;
}

// Bitta odamga yetmagan xabar (masalan, botni bloklagan) qolganlarini to'xtatmasin.
export async function send(chat_id, text, reply_markup, kind = 'parent') {
  try {
    return await tg('sendMessage', {
      chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup,
    }, kind);
  } catch (e) {
    console.error('send failed', e.message);
    return null;
  }
}

// Rasmni base64 emas, haqiqiy fayl qilib yuboradi. Yetmasa false qaytaradi.
export async function sendImage(method, chat_id, img, name, caption, kind = 'parent', reply_markup) {
  const f = new FormData();
  f.append('chat_id', String(chat_id)); f.append('caption', caption); f.append('parse_mode', 'HTML');
  if (reply_markup) f.append('reply_markup', JSON.stringify(reply_markup));
  f.append(method === 'sendPhoto' ? 'photo' : 'document', new Blob([img.data], { type: img.mime }), name);
  try { await tg(method, f, kind); return true; } catch (e) { console.error('send image failed', e.message); return false; }
}

// Ilova qaysi botniki ekanini manzildagi b dan biladi (1-bot uchun yozilmaydi)
export const botUrl = (path = '', id = bot().id) => `${appUrl()}/${path}${id === 1 ? '' : `${path.includes('?') ? '&' : '?'}b=${id}`}`;
export const appButton = (text, path = '') => ({ inline_keyboard: [[{ text, web_app: { url: botUrl(path) } }]] });
export const teacherButton = (text, path = '') => appButton(text, `ustoz/${path}`);
export const adminButton = (text, path = '') => ({ inline_keyboard: [[{ text, web_app: { url: `${appUrl()}/admin/${path}` } }]] });

export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return y.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function verifyInitData(raw, token, now = Date.now()) {
  if (!token) return null;
  const p = new URLSearchParams(raw || '');
  const hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const str = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const key = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  if (!safeEqual(hash, crypto.createHmac('sha256', key).update(str).digest('hex'))) return null;
  if (now / 1000 - Number(p.get('auth_date')) > 86400) return null;
  try { return JSON.parse(p.get('user')); } catch { return null; }
}
