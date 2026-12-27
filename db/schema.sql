-- Barcha jadvallar faqat server orqali o'qiladi: RLS yoqilgan, siyosat (policy) yo'q,
-- shuning uchun Supabase'ning ochiq API'sidan hech narsa ko'rinmaydi.
create table if not exists settings (key text primary key, value text not null);

create table if not exists users (
  tg_id bigint primary key,
  name text not null default '',
  role text not null default 'guest' check (role in ('guest','parent','teacher')),
  consent_at timestamptz,
  ai_ok boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists students (
  id bigint generated always as identity primary key,
  parent_id bigint not null references users(tg_id) on delete cascade,
  name text not null,
  status text not null default 'pending' check (status in ('pending','active','removed')),
  created_at timestamptz not null default now()
);
create index if not exists students_parent on students(parent_id);

create table if not exists assignments (
  id bigint generated always as identity primary key,
  subject text not null,
  topic text not null,
  note text not null default '',
  status text not null default 'draft' check (status in ('draft','scheduled','published')),
  publish_at timestamptz,
  due_at timestamptz,
  reminded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists assignments_status on assignments(status, publish_at);

create table if not exists questions (
  id bigint generated always as identity primary key,
  assignment_id bigint not null references assignments(id) on delete cascade,
  pos int not null,
  type text not null check (type in ('choice','short','open')),
  text text not null,
  options jsonb not null default '[]',
  answer text not null default '',
  explanation text not null default '',
  skill text not null default ''
);
create index if not exists questions_assignment on questions(assignment_id);

create table if not exists submissions (
  id bigint generated always as identity primary key,
  assignment_id bigint not null references assignments(id) on delete cascade,
  student_id bigint not null references students(id) on delete cascade,
  status text not null check (status in ('ai','teacher','done')),
  pct int,
  grade int,
  teacher_grade int,
  teacher_comment text not null default '',
  late boolean not null default false,
  ai_tries int not null default 0,
  ai_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index if not exists submissions_student on submissions(student_id);

create table if not exists answers (
  id bigint generated always as identity primary key,
  submission_id bigint not null references submissions(id) on delete cascade,
  question_id bigint not null references questions(id) on delete cascade,
  text text not null default '',
  score real,
  comment text not null default '',
  by_ai boolean not null default false,
  unique (submission_id, question_id)
);
create index if not exists answers_question on answers(question_id);

create table if not exists photos (
  answer_id bigint primary key references answers(id) on delete cascade,
  mime text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists gaps (
  id bigint generated always as identity primary key,
  student_id bigint not null references students(id) on delete cascade,
  subject text not null,
  topic text not null,
  level int not null default 0,
  closed boolean not null default false,
  next_at timestamptz not null default now(),
  notified boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (student_id, subject, topic)
);

create table if not exists practices (
  id bigint generated always as identity primary key,
  gap_id bigint not null references gaps(id) on delete cascade,
  explanation text not null default '',
  questions jsonb not null,
  answers jsonb,
  pct int,
  by_ai boolean not null default false,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists practices_gap on practices(gap_id);

alter table settings enable row level security;
alter table users enable row level security;
alter table students enable row level security;
alter table assignments enable row level security;
alter table questions enable row level security;
alter table submissions enable row level security;
alter table answers enable row level security;
alter table photos enable row level security;
alter table gaps enable row level security;
alter table practices enable row level security;
