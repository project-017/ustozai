import postgres from 'postgres';

export const sql = postgres(process.env.DATABASE_URL, {
  prepare: false, // Supabase transaction pooler
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  types: { bigint: { to: 20, from: [20], serialize: String, parse: Number } },
});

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
