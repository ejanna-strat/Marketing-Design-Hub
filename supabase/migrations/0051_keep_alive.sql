-- Owner, Dec 14: staging was paused on Dec 8 even though the keep-awake job
-- pinged it every 2 days. The old ping was refused ("permission denied"), and
-- Supabase doesn't seem to count that as activity. The job now calls this
-- function instead, which runs a real query and answers normally. It only
-- returns the current time: it reads and changes no data.

create or replace function public.keep_alive()
returns timestamptz
language sql stable set search_path = ''
as $$
  select now();
$$;

revoke all on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon, authenticated;
