-- Ustozlar login-parol bilan kiradi. Parol scrypt xeshi, sessiya sha256 xeshi ko'rinishida saqlanadi.
create table if not exists teachers (
  id bigint generated always as identity primary key,
  login text not null unique,
  name text not null,
  pass text not null,
  is_admin boolean not null default false,
  active boolean not null default true,
  must_change boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  hash text primary key,
  teacher_id bigint not null references teachers(id) on delete cascade,
  tg_id bigint not null,
  expires_at timestamptz not null
);
create index if not exists sessions_teacher on sessions(teacher_id);
create index if not exists sessions_tg on sessions(tg_id);
create table if not exists login_attempts (
  id bigint generated always as identity primary key,
  tg_id bigint not null,
  login text not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_time on login_attempts(created_at);
alter table teachers enable row level security;
alter table sessions enable row level security;
alter table login_attempts enable row level security;
-- Eski "bir martalik havola" usuli bekor qilindi
update users set role = case when consent_at is null then 'guest' else 'parent' end where role = 'teacher';
delete from settings where key = 'claim_code';
