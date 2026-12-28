-- Berilgan sertifikatlar. Rasm saqlanmaydi: shu ma'lumotdan ilovaning o'zi qayta chizadi
create table if not exists certificates (
  id bigint generated always as identity primary key,
  student_id bigint not null references students(id) on delete cascade,
  template text not null,
  doc text not null,
  award text not null default '',
  body text not null default '',
  place int check (place between 1 and 3),
  school text not null default '',
  class_name text not null default '',
  signer text not null default '',
  day text not null,
  to_group boolean not null default false,
  to_parent boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists certificates_student on certificates(student_id);
alter table certificates enable row level security;
