# Bilimdon

Boshlang'ich sinflar uchun Telegram botlar. Har bir o'qituvchiga ikkita bot (o'qituvchi va ota-onalar), hammasi bitta server va bitta bazada:
- **Bilimdon** (`/`) – ota-onalar va sinf guruhi: kunlik topshiriq, baho, bo'shliqlar ustida qayta mashq
- **Bilimdon Ustoz** (`/ustoz/`) – ustozlar, login va parol bilan: topshiriq tuzish, tekshirish, tahlil, hisobot, ustozlar ro'yxati
- **Admin** (`/admin/`) – egasi uchun: yangi bot ochish, obuna va to'lovlar, statistika. Login va parol xeshi `platform` jadvalida (`admin_login`, `admin_pass`), Sozlamalardan almashtiriladi

## Ko'p mijozli ishlash
Har bir jadvalda `bot_id` bor. `lib/db.js` har bir so'rovni `app.bot` belgilangan tranzaksiyada bajaradi, RLS siyosati (`db/access.sql`) boshqa botning qatorlarini yashiradi. Bot belgilanmagan so'rov xato beradi. Ilova manzilidagi `?b=<id>` qaysi bot ekanini bildiradi, imzo shu botning tokeni bilan tekshiriladi.
Bot tokenlari `bots` jadvalida `HOOK_SECRET` dan olingan kalit bilan shifrlangan: uni almashtirsangiz, hamma tokenlarni qayta kiritish kerak bo'ladi.

## Tuzilishi
- `public/` – Mini App (yig'ishsiz, oddiy JS)
- `api/index.js` – Vercel funksiyasi: Mini App API, webhooklar (`/api/hook/<id>/parent`, `/api/hook/<id>/ustoz`, `/api/hook/admin`; `/api/hook` va `/api/hook/ustoz` 1-botniki), jadval (`/api/cron`)
- `lib/` – baholash, AI (Gemini), bot, jadval mantig'i
- `db/schema.sql`, `db/002_teachers.sql`, `db/003_games.sql`, `db/004_teacher_tools.sql`, `db/005_certificates.sql`, `db/006_platform.sql`, `db/007_isolation.sql`, `db/008_activity.sql`, `db/access.sql` (shu tartibda) – Supabase Postgres jadvallari va ilova foydalanuvchisi

## Muhit o'zgaruvchilari (Vercel)
`DATABASE_URL`, `HOOK_SECRET`, `CRON_SECRET`. Bot tokenlari, umumiy Gemini kaliti va obuna sozlamalari admin paneldan kiritiladi va bazada turadi.

**Maxfiy kalitlarni bu repoga yozmang: u ochiq.**

`/api/cron` har 2 daqiqada `x-cron-secret` sarlavhasi bilan chaqirilishi kerak (Supabase `pg_cron` + `pg_net`).

## Kirish himoyasi
Ustoz API'si uchun ustozlar botining imzosi va shu Telegram akkauntiga bog'langan sessiya kerak. Parollar scrypt bilan xeshlanadi, urinishlar cheklangan. Sozlamalar, AI kaliti va ustozlar ro'yxati faqat bosh ustozga ochiq.

## Sinov
Bo'sh Postgres bazasi kerak, sinov undagi `public` sxemasini **o'chirib** qayta yaratadi:

    TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/test npm test
