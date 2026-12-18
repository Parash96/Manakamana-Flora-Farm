-- Admin account (username, email, password hash, session version, pending reset token hash).
-- Additive only. Server-only like every other table: RLS on, no policies, service key only.
-- Run this BEFORE deploying the code that reads it (until then the app falls back to the ADMIN_* env vars).
create table if not exists admin_credentials (
  id int primary key default 1 check (id = 1),
  data jsonb not null
);

alter table admin_credentials enable row level security;
