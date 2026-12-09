-- A harmless public function for the GitHub keepalive workflow. Tables are not
-- readable by the anon key (on purpose), so the ping calls this instead. It
-- touches the database, reads no user data and returns only the time.
create or replace function public.keepalive() returns timestamptz
language sql stable security invoker set search_path = '' as $$ select now() $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
