import { sql, withDb, asBot, asPlatform } from '../lib/db.js';
import { botToken, verifyInitData, safeEqual } from '../lib/telegram.js';
import { bySession, touch } from '../lib/auth.js';
import { onUpdate, onTeacherUpdate } from '../lib/hook.js';
import { cronAll } from '../lib/billing.js';
import { loadBot, hookSecret, isOwner } from '../lib/bots.js';
import { adminRoute, adminLogin, onAdminUpdate } from '../lib/admin.js';
import { parentRoute, teacherRoute, doLogin, HttpError } from '../lib/routes.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

// O'qish so'rovlari osilib qolsa, yangi ulanishda bir marta takrorlanadi. Yozish takrorlanmaydi.
const wait = Number(process.env.DB_RETRY_MS) || 5000;
export const handle = (req) => (req.method === 'GET' ? withDb(async () => {
  const res = await respond(req);
  if (res.status !== 500) return res;
  await new Promise((r) => { setTimeout(r, 200 + Math.random() * 400); });
  return respond(req);
}, wait) : withDb(() => respond(req)));

async function respond(req) {
  const path = new URL(req.url).pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  try {
    // /hook va /hook/ustoz: 1-botning dastlabki manzillari
    const h = /^hook(?:\/(admin|ustoz)|\/(\d+)\/(parent|ustoz))?$/.exec(path);
    if (h) {
      const id = Number(h[2] || 1), staffBot = h[1] === 'ustoz' || h[3] === 'ustoz', own = h[1] === 'admin';
      const secret = own ? hookSecret('admin') : h[2] ? hookSecret(`${id}:${staffBot ? 'teacher' : 'parent'}`) : process.env.HOOK_SECRET;
      if (!safeEqual(req.headers.get('x-telegram-bot-api-secret-token'), secret)) return json({ error: 'forbidden' }, 403);
      const u = await req.json(), b = !own && await loadBot(id);
      // Xatoda ham 200: aks holda Telegram bir xil xabarni qayta-qayta yuboradi
      await (own ? asPlatform(() => onAdminUpdate(u)) : b ? asBot(b, () => (staffBot ? onTeacherUpdate : onUpdate)(u)) : Promise.resolve()).catch((e) => console.error('hook', e));
      return json({ ok: true });
    }
    if (path === 'cron') {
      if (!safeEqual(req.headers.get('x-cron-secret'), process.env.CRON_SECRET)) return json({ error: 'forbidden' }, 403);
      await cronAll();
      return json({ ok: true });
    }
    const post = async () => (req.method === 'POST' ? (await req.json().catch(() => null)) || {} : {});
    if (path.startsWith('a/')) {
      const who = await signed(req, 'admin');
      const body = await post();
      if (path === 'a/login' && req.method === 'POST') return json(await asPlatform(() => adminLogin(who.id, body)));
      if (!(await isOwner(who.id))) return json({ error: 'Login va parol bilan kiring', login: true }, 401);
      const out = await asPlatform(() => adminRoute(who.id, req.method, path, body));
      return out instanceof Response ? out : json(out);
    }
    const b = await loadBot(Number(req.headers.get('x-bot')) || 1);
    if (!b) return json({ error: "Bu bot o'chirilgan." }, 404);
    return await asBot(b, async () => inBot(req, path, await post()));
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(path, e);
    return json({ error: "Kutilmagan xato. Qayta urinib ko'ring." }, 500);
  }
}

async function signed(req, kind) {
  const who = verifyInitData(req.headers.get('x-init-data'), await botToken(kind));
  if (!who?.id) throw new HttpError(401, "Ilovani Telegram ichidan oching. Ochiq bo'lsa, yopib qayta kiring.");
  return who;
}

async function inBot(req, path, body) {
  const staff = path.startsWith('t/'), who = await signed(req, staff ? 'teacher' : 'parent');
  if (staff) {
    if (path === 't/login' && req.method === 'POST') return json(await doLogin(who.id, body));
    const teacher = await bySession(req.headers.get('x-session'), who.id);
    if (!teacher) return json({ error: 'Login va parol bilan kiring', login: true }, 401);
    const out = await teacherRoute(teacher, req.method, path, body);
    await touch(teacher, req.method, path);
    return out instanceof Response ? out : json(out);
  }
  const name = [who.first_name, who.last_name].filter(Boolean).join(' ').slice(0, 100);
  // Yozish faqat yangi odam yoki ism o'zgarganda: oddiy so'rov bazani band qilmaydi
  let [user] = await sql`select * from users where tg_id = ${who.id}`;
  if (user?.name !== name) [user] = await sql`insert into users (tg_id, name) values (${who.id}, ${name})
    on conflict (bot_id, tg_id) do update set name = excluded.name returning *`;
  if (!(Date.now() - user.seen_at < 36e5)) await sql`update users set seen_at = now() where tg_id = ${who.id}`;
  const out = await parentRoute(user, req.method, path, body);
  return out instanceof Response ? out : json(out);
}

export default { fetch: handle };
