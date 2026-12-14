-- Fillie cloud schema, part 11: the local job agent mirrors its applications here.
-- Additive: new columns, a wider status list, a token table and a private bucket for the resume sent.
-- Safe to run more than once. Apply BEFORE deploying the `agent` function or updating the extension.

alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check
  check (status in ('drafted','filled','needs_human','applied','interview','offer','rejected','ghosted','withdrawn'));

alter table public.applications
  add column if not exists external_id     text,
  add column if not exists source          text not null default '',
  add column if not exists jd_snapshot     text not null default '',
  add column if not exists cover_letter    text not null default '',
  add column if not exists answers         jsonb not null default '{}'::jsonb,
  add column if not exists fit_score       smallint,
  add column if not exists recruiter_email text not null default '',
  add column if not exists follow_up_at    date,
  add column if not exists resume_path     text not null default '',
  add column if not exists resume_sha256   text not null default '';

create unique index if not exists applications_external_idx
  on public.applications (user_id, external_id) where external_id is not null;

-- Personal access tokens for the agent. Only the SHA-256 of a token is stored.
create table if not exists public.agent_tokens (
  token_hash   text primary key check (length(token_hash) = 64),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null default 'job agent',
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.agent_tokens enable row level security;

drop policy if exists "own tokens: read"   on public.agent_tokens;
drop policy if exists "own tokens: insert" on public.agent_tokens;
drop policy if exists "own tokens: delete" on public.agent_tokens;
create policy "own tokens: read"   on public.agent_tokens for select using (auth.uid() = user_id);
create policy "own tokens: insert" on public.agent_tokens for insert with check (auth.uid() = user_id);
create policy "own tokens: delete" on public.agent_tokens for delete using (auth.uid() = user_id);

revoke all on table public.agent_tokens from anon, authenticated, service_role;
grant select, insert, delete on table public.agent_tokens to authenticated;
grant select, insert, update, delete on table public.agent_tokens to service_role;

-- The resume that went out with each application. Private; each user reads only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agent-resumes', 'agent-resumes', false, 6291456, array['application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "own agent resumes: read" on storage.objects;
create policy "own agent resumes: read" on storage.objects for select to authenticated
  using (bucket_id = 'agent-resumes' and (storage.foldername(name))[1] = auth.uid()::text);
