import { sql, withDb } from '../lib/db.js';
import { botToken, verifyInitData, safeEqual } from '../lib/telegram.js';
import { bySession } from '../lib/auth.js';
import { onUpdate, onTeacherUpdate } from '../lib/hook.js';
import { cron } from '../lib/work.js';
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
    if (path === 'hook' || path === 'hook/ustoz') {
      if (!safeEqual(req.headers.get('x-telegram-bot-api-secret-token'), process.env.HOOK_SECRET)) return json({ error: 'forbidden' }, 403);
      // Xatoda ham 200: aks holda Telegram bir xil xabarni qayta-qayta yuboradi
      await (path === 'hook' ? onUpdate : onTeacherUpdate)(await req.json()).catch((e) => console.error('hook', e));
      return json({ ok: true });
    }
    if (path === 'cron') {
      if (!safeEqual(req.headers.get('x-cron-secret'), process.env.CRON_SECRET)) return json({ error: 'forbidden' }, 403);
      await cron();
      return json({ ok: true });
    }
    const staff = path.startsWith('t/');
    const who = verifyInitData(req.headers.get('x-init-data'), await botToken(staff ? 'teacher' : 'parent'));
    if (!who?.id) return json({ error: "Ilovani Telegram ichidan oching. Ochiq bo'lsa, yopib qayta kiring." }, 401);
    const body = req.method === 'POST' ? (await req.json().catch(() => null)) || {} : {};
    if (staff) {
      if (path === 't/login' && req.method === 'POST') return json(await doLogin(who.id, body));
      const teacher = await bySession(req.headers.get('x-session'), who.id);
      if (!teacher) return json({ error: 'Login va parol bilan kiring', login: true }, 401);
      const out = await teacherRoute(teacher, req.method, path, body);
      return out instanceof Response ? out : json(out);
    }
    const name = [who.first_name, who.last_name].filter(Boolean).join(' ').slice(0, 100);
    // Yozish faqat yangi odam yoki ism o'zgarganda: oddiy so'rov bazani band qilmaydi
    let [user] = await sql`select * from users where tg_id = ${who.id}`;
    if (user?.name !== name) [user] = await sql`insert into users (tg_id, name) values (${who.id}, ${name})
      on conflict (tg_id) do update set name = excluded.name returning *`;
    const out = await parentRoute(user, req.method, path, body);
    return out instanceof Response ? out : json(out);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(path, e);
    return json({ error: "Kutilmagan xato. Qayta urinib ko'ring." }, 500);
  }
}

export default { fetch: handle };
