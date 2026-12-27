# Yordamchi Ustoz

4-sinf uchun Telegram bot va Mini App: kunlik topshiriq, avtomatik tekshirish va baholash, bilimdagi bo'shliqlarni aniqlab qayta mashq qildirish.

## Tuzilishi
- `public/` – Mini App (yig'ishsiz, oddiy JS)
- `api/index.js` – Vercel funksiyasi: Mini App API, Telegram webhook (`/api/hook`), jadval (`/api/cron`)
- `lib/` – baholash, AI (Gemini), bot, jadval mantig'i
- `db/schema.sql`, `db/access.sql` – Supabase Postgres jadvallari va ilova foydalanuvchisi

## Muhit o'zgaruvchilari (Vercel)
`DATABASE_URL`, `BOT_TOKEN`, `BOT_USERNAME`, `APP_URL`, `HOOK_SECRET`, `CRON_SECRET`. Gemini kaliti ilovaning Sozlamalar bo'limidan kiritiladi va bazada saqlanadi.

**Maxfiy kalitlarni bu repoga yozmang: u ochiq.**

`/api/cron` har 5 daqiqada `x-cron-secret` sarlavhasi bilan chaqirilishi kerak (Supabase `pg_cron` + `pg_net`).

## Sinov
Bo'sh Postgres bazasi kerak, sinov undagi `public` sxemasini **o'chirib** qayta yaratadi:

    TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/test npm test
