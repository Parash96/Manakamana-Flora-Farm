-- Customer accounts (email + password, Google sign-in) and their one-time tokens.
-- Additive only; nothing existing changes. Server-only like every other table: RLS on, no policies, service key only.
-- Run this BEFORE deploying the code that reads it. Until then account features show "unavailable" and checkout is unaffected.

create table if not exists customers (
  id text primary key,
  -- stored lower-cased, so Postgres itself enforces "one account per email"
  email text not null unique,
  google_sub text unique,
  created_at timestamptz not null default now(),
  -- name, phone, passwordHash?, verified, sv (session version), rev (compare-and-set counter), createdAt
  data jsonb not null
);

-- id = SHA-256 of the token (the token itself is never stored).
create table if not exists customer_tokens (
  id text primary key,
  customer_id text not null references customers(id) on delete cascade,
  purpose text not null check (purpose in ('verify', 'reset')),
  expires_at timestamptz not null
);
create index if not exists customer_tokens_customer on customer_tokens (customer_id, purpose);

alter table customers enable row level security;
alter table customer_tokens enable row level security;

-- Order history and e-mail linking look orders up by owner / e-mail.
create index if not exists orders_customer_id on orders ((data->>'customerId'));
create index if not exists orders_email_lower on orders (lower(data->>'email'));
