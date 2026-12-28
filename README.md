# Bilimdon

4-sinf uchun ikki Telegram bot va ikki Mini App, bitta umumiy baza bilan:
- **Bilimdon** (`/`) – ota-onalar va sinf guruhi: kunlik topshiriq, baho, bo'shliqlar ustida qayta mashq
- **Bilimdon Ustoz** (`/ustoz/`) – ustozlar, login va parol bilan: topshiriq tuzish, tekshirish, tahlil, hisobot, ustozlar ro'yxati

## Tuzilishi
- `public/` – Mini App (yig'ishsiz, oddiy JS)
- `api/index.js` – Vercel funksiyasi: Mini App API, ikki bot webhooki (`/api/hook`, `/api/hook/ustoz`), jadval (`/api/cron`)
- `lib/` – baholash, AI (Gemini), bot, jadval mantig'i
- `db/schema.sql`, `db/002_teachers.sql`, `db/003_games.sql`, `db/004_teacher_tools.sql`, `db/005_certificates.sql`, `db/access.sql` (shu tartibda) – Supabase Postgres jadvallari va ilova foydalanuvchisi

## Muhit o'zgaruvchilari (Vercel)
`DATABASE_URL`, `BOT_TOKEN`, `BOT_USERNAME`, `HOOK_SECRET`, `CRON_SECRET`. Ustozlar boti tokeni bazadagi `settings.teacher_token` da yoki `TEACHER_BOT_TOKEN` da turadi (`TEACHER_BOT_USERNAME` ixtiyoriy). Gemini kaliti ilovaning Sozlamalar bo'limidan kiritiladi va bazada saqlanadi.

**Maxfiy kalitlarni bu repoga yozmang: u ochiq.**

`/api/cron` har 2 daqiqada `x-cron-secret` sarlavhasi bilan chaqirilishi kerak (Supabase `pg_cron` + `pg_net`).

## Kirish himoyasi
Ustoz API'si uchun ustozlar botining imzosi va shu Telegram akkauntiga bog'langan sessiya kerak. Parollar scrypt bilan xeshlanadi, urinishlar cheklangan. Sozlamalar, AI kaliti va ustozlar ro'yxati faqat bosh ustozga ochiq.

## Sinov
Bo'sh Postgres bazasi kerak, sinov undagi `public` sxemasini **o'chirib** qayta yaratadi:

    TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/test npm test
