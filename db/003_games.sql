-- O'yinlardagi eng yaxshi natija, har bir bola va o'yin uchun bitta qator
create table if not exists game_scores (
  student_id bigint not null references students(id) on delete cascade,
  game text not null,
  best int not null,
  plays int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (student_id, game)
);
alter table game_scores enable row level security;
