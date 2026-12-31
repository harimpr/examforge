-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.examforge_students (
  device_id text primary key,
  uploads integer not null default 0,
  history jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.examforge_students enable row level security;
-- No public policies: only the server (service role key) can read/write.
