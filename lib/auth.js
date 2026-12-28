import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { tkDate } from './time.js';
import { sql } from './db.js';

const scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const DAYS = 60;

export async function hashPass(p) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(p, salt, 32)).toString('hex')}`;
}
export async function checkPass(p, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(p, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}
// O'qishga qulay tasodifiy parol: adashtiradigan belgilar (0/o, 1/l) yo'q
export const makePass = () => Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[crypto.randomInt(31)]).join('');

let dummy;
// Qaytaradi: { token } yoki { error }
export async function login(tg_id, login, pass) {
  // Avval urinish yoziladi, keyin sanaladi: parallel so'rovlar cheklovni aylanib o'tolmaydi
  const [{ id }] = await sql`insert into login_attempts (tg_id, login) values (${tg_id}, ${login}) returning id`;
  const [n] = await sql`select count(*) filter (where tg_id = ${tg_id} and created_at > now() - interval '15 minutes')::int mine,
    count(*) filter (where login = ${login})::int same from login_attempts where created_at > now() - interval '1 hour'`;
  if (n.mine > 5 || n.same > 30) return { error: "Juda ko'p urinish bo'ldi. 15 daqiqadan keyin qayta kiring.", status: 429 };
  const [t] = await sql`select * from teachers where login = ${login}`;
  dummy ??= await hashPass('-');
  const ok = await checkPass(pass, t?.pass || dummy);
  if (!ok || !t?.active) return { error: "Login yoki parol noto'g'ri", status: 403 };
  await sql`delete from login_attempts where tg_id = ${tg_id} or id = ${id}`;
  const token = crypto.randomBytes(32).toString('hex');
  await sql`insert into sessions (hash, teacher_id, tg_id, expires_at) values (${sha(token)}, ${t.id}, ${tg_id}, now() + ${DAYS} * interval '1 day')`;
  return { token };
}

// Sessiya faqat o'zi ochilgan Telegram akkauntida ishlaydi
export async function bySession(token, tg_id) {
  if (!/^[0-9a-f]{64}$/.test(token || '')) return null;
  const [t] = await sql`select t.id, t.login, t.name, t.is_admin, t.must_change, s.hash, s.tg_id, d.last_at from sessions s join teachers t on t.id = s.teacher_id
    left join teacher_days d on d.teacher_id = t.id and d.day = ${tkDate()}
    where s.hash = ${sha(token)} and s.tg_id = ${tg_id} and s.expires_at > now() and t.active`;
  return t || null;
}
// Qaysi funksiya ishlatilgani: egasi nima foydali, nima ortiqcha ekanini ko'radi
const ACTS = { 't/a': 'topshiriq', 't/generate': 'ai_savol', 't/s/:id': 'tekshirish', 't/announce': 'elon', 't/report': 'hisobot', 't/student/:id/report': 'hisobot', 't/remind': 'eslatma', 't/student/:id/message': 'xabar', 't/export': 'jurnal', 't/certs': 'sertifikat' };
export async function touch(t, method, path) {
  const act = method === 'POST' ? ACTS[path.replace(/\d+/g, ':id')] ?? null : null;
  if (t.must_change || (!act && t.last_at && Date.now() - t.last_at < 3e5)) return; // oddiy ko'rish har 5 daqiqada bir yoziladi
  await sql`insert into teacher_days as d (teacher_id, day, used) values (${t.id}, ${tkDate()}, case when ${act}::text is null then '{}'::jsonb else jsonb_build_object(${act}::text, 1) end)
    on conflict (teacher_id, day) do update set visits = d.visits + (d.last_at < now() - interval '30 minutes')::int, last_at = now(),
      used = case when ${act}::text is null then d.used else jsonb_set(d.used, array[${act}::text], to_jsonb(coalesce((d.used ->> ${act}::text)::int, 0) + 1)) end`.catch((e) => console.error('faollik', e.message));
}
export const teacherChats = async (head = false) => (await sql`select distinct s.tg_id from sessions s join teachers t on t.id = s.teacher_id
  where t.active and s.expires_at > now() and (t.is_admin or ${!head})`).map((r) => r.tg_id);
export const isTeacher = async (tg_id) => (await teacherChats()).includes(tg_id);
