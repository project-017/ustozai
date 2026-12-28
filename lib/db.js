import { AsyncLocalStorage } from 'node:async_hooks';
import postgres from 'postgres';

const connect = () => postgres(process.env.DATABASE_URL, {
  prepare: false, // Supabase transaction pooler
  max: 2, // pooler jami 200 ta ulanish qabul qiladi, tig'iz paytda esa o'nlab server nusxasi ochiladi
  max_pipeline: 1, // pooler orqali bitta ulanishda ustma-ust so'rov yuborilmasin
  idle_timeout: 5,
  connect_timeout: 10,
  types: { bigint: { to: 20, from: [20], serialize: String, parse: Number } },
});
let db = connect();

// Har bir so'rov bitta bot nomidan yoki egasi (platforma) nomidan bajariladi. Baza (RLS) boshqa botning qatorlarini ko'rsatmaydi.
const scope = new AsyncLocalStorage();
export const bot = () => scope.getStore()?.bot;
export const asBot = (b, fn) => scope.run({ bot: b }, async () => await fn());
export const asPlatform = (fn) => scope.run({}, async () => await fn());
async function scoped(fn) {
  const s = scope.getStore();
  if (!s) throw new Error("So'rov qaysi botga tegishli ekani ko'rsatilmagan");
  const { r } = await db.begin(async (t) => {
    await (s.bot ? t`select set_config('app.bot', ${String(s.bot.id)}, true)` : t`select set_config('app.admin', '1', true)`);
    return { r: await fn(t) };
  });
  return r;
}
// Oddiy `sql` kabi yoziladi, lekin har bir so'rov o'z doirasi belgilangan tranzaksiyada ketadi.
// Boshqa so'rov ichiga qism bo'lib qo'yilganida esa o'zi bajarilmaydi.
export const sql = Object.assign((s, ...v) => {
  const q = db(s, ...v);
  if (!s?.raw) return q;
  let p;
  const run = () => (p ??= scoped((t) => t`${q}`));
  q.then = (a, b) => run().then(a, b);
  q.catch = (f) => run().catch(f);
  q.finally = (f) => run().finally(f);
  return q;
}, { begin: scoped, json: (x) => db.json(x) });

// Server bo'sh turganda muzlatiladi va ochiq ulanishlar bildirmasdan uzilib qolishi mumkin.
// Shunday ulanishga yuborilgan so'rov daqiqalab osilib turadi, shuning uchun ulanishlar yangilanadi.
function reconnect(old) {
  if (db !== old) return;
  db = connect();
  old.end({ timeout: 10 }).catch(() => {});
}
let active = 0, last = Date.now();
export async function withDb(fn, retryAfter = 0) {
  if (!active && Date.now() - last > 10_000) reconnect(db);
  active++;
  try {
    if (!retryAfter) return await fn();
    const used = db, first = fn();
    let timer;
    const late = new Promise((r) => { timer = setTimeout(r, retryAfter, late0); });
    const out = await Promise.race([first, late]).finally(() => clearTimeout(timer));
    if (out !== late0) return out;
    first.catch(() => {});
    console.error('baza javob bermadi, qayta ulanmoqda');
    reconnect(used);
    return await fn();
  } finally { active--; last = Date.now(); }
}
const late0 = Symbol('late');

export async function getSettings() {
  const rows = await sql`select key, value from settings`;
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    ...s,
    publish_time: s.publish_time || '09:00',
    due_time: s.due_time || '20:00',
    class_name: s.class_name || '4-sinf',
    ai_own: !!s.gemini_key,
    gemini_key: s.gemini_key || bot()?.ai_key,
    subjects: s.subjects ? JSON.parse(s.subjects) : DEFAULT_SUBJECTS,
  };
}

// Har bir so'rovda o'qiladigan sozlamalar uchun qisqa xotira. Aniq holat kerak joyda (jadval, guruh) getSettings ishlatiladi.
const cache = new Map();
export async function cachedSettings() {
  const { id } = bot();
  let c = cache.get(id);
  if (!c || Date.now() - c.at > 10_000) { c = { at: Date.now(), v: await getSettings() }; cache.set(id, c); }
  return c.v;
}

export const setSetting = (key, value) => {
  cache.delete(bot().id);
  return sql`insert into settings (key, value) values (${key}, ${String(value)})
      on conflict (bot_id, key) do update set value = excluded.value`;
};

export const DEFAULT_SUBJECTS = [
  'Matematika', 'Ona tili', "O'qish savodxonligi", 'Tabiiy fanlar', 'Ingliz tili',
  'Rus tili', 'Tarbiya', 'Informatika', 'Texnologiya', "Tasviriy san'at", 'Musiqa', 'Jismoniy tarbiya',
];
