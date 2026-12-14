-- Fillie cloud schema, part 12: the whole record of an application, edits made in Fillie for the job
-- agent to pick up, and the agent's daily shortlist. Additive and safe to run more than once.

alter table public.applications
  add column if not exists details    jsonb not null default '{}'::jsonb,
  add column if not exists user_edits jsonb;

create table if not exists public.shortlist (
  user_id     uuid not null references auth.users(id) on delete cascade,
  external_id text not null check (length(external_id) between 1 and 200),
  data        jsonb not null default '{}'::jsonb,
  -- '' = not decided, 'want' = apply to it, 'skip' = not interested
  choice      text not null default '' check (choice in ('', 'want', 'skip')),
  day         date not null default current_date,
  primary key (user_id, external_id)
);
alter table public.shortlist enable row level security;

drop policy if exists "own shortlist: read"   on public.shortlist;
drop policy if exists "own shortlist: choose" on public.shortlist;
create policy "own shortlist: read"   on public.shortlist for select using (auth.uid() = user_id);
create policy "own shortlist: choose" on public.shortlist for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on table public.shortlist from anon, authenticated, service_role;
grant select on table public.shortlist to authenticated;
grant update (choice) on table public.shortlist to authenticated;
grant select, insert, update, delete on table public.shortlist to service_role;
