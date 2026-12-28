-- Ko'p mijozli tizim, 1-qadam: eski kod ham, yangi kod ham ishlayveradi.
create table if not exists bots (
  id bigint generated always as identity primary key,
  name text not null,                       -- o'qituvchi
  school text not null default '',
  phone text not null default '',
  note text not null default '',
  parent_tg bigint unique, parent_username text, parent_token text,   -- tokenlar shifrlangan (lib/bots.js)
  teacher_tg bigint unique, teacher_username text, teacher_token text,
  status text not null default 'active' check (status in ('active', 'paused')),
  home boolean not null default false,      -- egasining o'z boti: o'chirilmaydi
  price int not null default 0 check (price >= 0),
  paid_until date,                          -- bo'sh: muddatsiz bepul
  problem text,
  created_at timestamptz not null default now()
);
insert into bots (name, home) select 'Asosiy sinf', true where not exists (select 1 from bots);
create table if not exists platform (key text primary key, value text not null);
create table if not exists payments (
  id bigint generated always as identity primary key,
  bot_id bigint not null references bots(id) on delete cascade,
  months int not null check (months between 1 and 24),
  amount int not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  method text not null default 'karta',
  note text not null default '',
  receipt bytea,
  until date,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists payments_pending on payments(bot_id) where status = 'pending';
create index if not exists payments_bot on payments(bot_id, created_at);
create table if not exists events (
  id bigint generated always as identity primary key,
  bot_id bigint references bots(id) on delete set null,
  text text not null,
  created_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['settings','users','students','assignments','questions','submissions','answers','photos','gaps','practices','teachers','sessions','login_attempts','game_scores','certificates'] loop
    execute format('alter table %I add column if not exists bot_id bigint not null default 1 references bots(id) on delete cascade', t);
    execute format($q$alter table %I alter column bot_id set default coalesce(nullif(current_setting('app.bot', true), '')::bigint, 1)$q$, t);
    execute format('create index if not exists %I on %I(bot_id)', t || '_bot', t);
  end loop;
end $$;
create unique index if not exists settings_bot_key on settings(bot_id, key);
create unique index if not exists users_bot_tg on users(bot_id, tg_id);
create unique index if not exists teachers_bot_login on teachers(bot_id, login);
alter table bots enable row level security;
alter table platform enable row level security;
alter table payments enable row level security;
alter table events enable row level security;
