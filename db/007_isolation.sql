-- 2-qadam: yangi kod ishga tushgach. Kalitlar har bir bot ichida alohida bo'ladi, bot ko'rsatilmasa yozib bo'lmaydi.
alter table settings drop constraint if exists settings_pkey;
alter table settings add constraint settings_pkey primary key using index settings_bot_key;
alter table students drop constraint if exists students_parent_id_fkey;
alter table users drop constraint if exists users_pkey;
alter table users add constraint users_pkey primary key using index users_bot_tg;
alter table students add constraint students_parent_id_fkey foreign key (bot_id, parent_id) references users(bot_id, tg_id) on delete cascade;
alter table teachers drop constraint if exists teachers_login_key;
do $$ declare t text; begin
  foreach t in array array['settings','users','students','assignments','questions','submissions','answers','photos','gaps','practices','teachers','sessions','login_attempts','game_scores','certificates'] loop
    execute format($q$alter table %I alter column bot_id set default nullif(current_setting('app.bot', true), '')::bigint$q$, t);
  end loop;
end $$;
