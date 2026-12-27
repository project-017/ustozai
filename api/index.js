import { sql } from '../lib/db.js';
import { verifyInitData, safeEqual } from '../lib/telegram.js';
import { onUpdate } from '../lib/hook.js';
import { cron } from '../lib/work.js';
import { route, HttpError } from '../lib/routes.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

export async function handle(req) {
  const path = new URL(req.url).pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  try {
    if (path === 'hook') {
      if (!safeEqual(req.headers.get('x-telegram-bot-api-secret-token'), process.env.HOOK_SECRET)) return json({ error: 'forbidden' }, 403);
      // Xatoda ham 200: aks holda Telegram bir xil xabarni qayta-qayta yuboradi
      await onUpdate(await req.json()).catch((e) => console.error('hook', e));
      return json({ ok: true });
    }
    if (path === 'cron') {
      if (!safeEqual(req.headers.get('x-cron-secret'), process.env.CRON_SECRET)) return json({ error: 'forbidden' }, 403);
      await cron();
      return json({ ok: true });
    }
    const who = verifyInitData(req.headers.get('x-init-data'));
    if (!who?.id) return json({ error: "Ilovani Telegram ichidan oching. Ochiq bo'lsa, yopib qayta kiring." }, 401);
    const name = [who.first_name, who.last_name].filter(Boolean).join(' ').slice(0, 100);
    const [user] = await sql`insert into users (tg_id, name) values (${who.id}, ${name})
      on conflict (tg_id) do update set name = excluded.name returning *`;
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const out = await route(user, req.method, path, body || {});
    return out instanceof Response ? out : json(out);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(path, e);
    return json({ error: "Kutilmagan xato. Qayta urinib ko'ring." }, 500);
  }
}

export default { fetch: handle };
