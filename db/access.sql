-- Ilova faqat o'z jadvallariga kira oladigan alohida foydalanuvchi bilan ulanadi.
-- Parolni qo'lda bering: alter role ustozai_app with login password '...';
-- Har bir tranzaksiya boshida lib/db.js app.bot (bitta bot) yoki app.admin (egasi) ni belgilaydi. Belgilanmasa, hech narsa ko'rinmaydi.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'ustozai_app') then create role ustozai_app; end if;
end $$;
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to ustozai_app;
grant select, insert, update, delete on all tables in schema public to ustozai_app;
do $$ declare t text; owner text := $q$(select current_setting('app.admin', true) = '1')$q$; mine text; begin
  mine := $q$bot_id = (select nullif(current_setting('app.bot', true), '')::bigint) or $q$ || owner;
  foreach t in array array['settings','users','students','assignments','questions','submissions','answers','photos','gaps','practices','teachers','sessions','login_attempts','game_scores','certificates','payments','teacher_days'] loop
    execute format('drop policy if exists app on public.%I', t);
    execute format('create policy app on public.%I for all to ustozai_app using (%s) with check (%s)', t, mine, mine);
  end loop;
  foreach t in array array['bots','platform','events'] loop
    execute format('drop policy if exists app on public.%I', t);
    execute format('create policy app on public.%I for all to ustozai_app using (%s) with check (%s)', t, owner, owner);
  end loop;
end $$;
