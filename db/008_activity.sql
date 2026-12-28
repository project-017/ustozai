-- O'qituvchi va bot faolligi: egasining tahlili uchun. Eski kod ham ishlayveradi.
create table if not exists teacher_days (
  bot_id bigint not null default nullif(current_setting('app.bot', true), '')::bigint references bots(id) on delete cascade,
  teacher_id bigint not null references teachers(id) on delete cascade,
  day date not null,
  visits int not null default 1,            -- 30 daqiqadan uzoq tanaffusdan keyingi kirish yangi hisoblanadi
  used jsonb not null default '{}',         -- qaysi funksiya necha marta ishlatildi
  last_at timestamptz not null default now(),
  primary key (teacher_id, day)
);
create index if not exists teacher_days_bot on teacher_days(bot_id, day);
alter table teacher_days enable row level security;
alter table users add column if not exists seen_at timestamptz;
