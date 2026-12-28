import postgres from 'postgres';

const connect = () => postgres(process.env.DATABASE_URL, {
  prepare: false, // Supabase transaction pooler
  max: 2, // pooler jami 200 ta ulanish qabul qiladi, tig'iz paytda esa o'nlab server nusxasi ochiladi
  max_pipeline: 1, // pooler orqali bitta ulanishda ustma-ust so'rov yuborilmasin
  idle_timeout: 5,
  connect_timeout: 10,
  types: { bigint: { to: 20, from: [20], serialize: String, parse: Number } },
});
export let sql = connect();

// Server bo'sh turganda muzlatiladi va ochiq ulanishlar bildirmasdan uzilib qolishi mumkin.
// Shunday ulanishga yuborilgan so'rov daqiqalab osilib turadi, shuning uchun ulanishlar yangilanadi.
function reconnect(old) {
  if (sql !== old) return;
  sql = connect();
  old.end({ timeout: 10 }).catch(() => {});
}
let active = 0, last = Date.now();
export async function withDb(fn, retryAfter = 0) {
  if (!active && Date.now() - last > 10_000) reconnect(sql);
  active++;
  try {
    if (!retryAfter) return await fn();
    const used = sql, first = fn();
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
    subjects: s.subjects ? JSON.parse(s.subjects) : DEFAULT_SUBJECTS,
  };
}

// Har bir so'rovda o'qiladigan sozlamalar uchun qisqa xotira. Aniq holat kerak joyda (jadval, guruh) getSettings ishlatiladi.
let cache, cachedAt = 0;
export async function cachedSettings() {
  if (Date.now() - cachedAt > 10_000) { cache = await getSettings(); cachedAt = Date.now(); }
  return cache;
}

export const setSetting = (key, value) => {
  cachedAt = 0;
  return sql`insert into settings (key, value) values (${key}, ${String(value)})
      on conflict (key) do update set value = excluded.value`;
};

export const DEFAULT_SUBJECTS = [
  'Matematika', 'Ona tili', "O'qish savodxonligi", 'Tabiiy fanlar', 'Ingliz tili',
  'Rus tili', 'Tarbiya', 'Informatika', 'Texnologiya', "Tasviriy san'at", 'Musiqa', 'Jismoniy tarbiya',
];
