-- Ilova faqat o'z jadvallariga kira oladigan alohida foydalanuvchi bilan ulanadi.
-- Parolni qo'lda bering: alter role ustozai_app with login password '...';
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'ustozai_app') then create role ustozai_app; end if;
end $$;
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to ustozai_app;
grant select, insert, update, delete on all tables in schema public to ustozai_app;
do $$ declare t text; begin
  foreach t in array array['settings','users','students','assignments','questions','submissions','answers','photos','gaps','practices','teachers','sessions','login_attempts','game_scores','certificates'] loop
    execute format('drop policy if exists app on public.%I', t);
    execute format('create policy app on public.%I for all to ustozai_app using (true) with check (true)', t);
  end loop;
end $$;
