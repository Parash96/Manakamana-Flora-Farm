-- Manakamana Flora Farm: initial schema.
-- All access is server-side with the service key. RLS is enabled with NO anon
-- policies, so the anon key can read and write nothing.

create table products (
  id text primary key,
  slug text not null unique,
  category text not null,
  sort_order int not null default 0,
  data jsonb not null
);

create table orders (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

create table leads (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

create table settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null
);

create table order_seq (
  day text primary key,
  n int not null
);

create table rate_hits (
  id bigint generated always as identity primary key,
  bucket text not null,
  at timestamptz not null default now()
);
create index rate_hits_bucket_at on rate_hits (bucket, at);

create function next_order_seq(p_day text) returns int
language sql as $$
  insert into order_seq (day, n) values (p_day, 1)
  on conflict (day) do update set n = order_seq.n + 1
  returning n;
$$;

alter table products enable row level security;
alter table orders enable row level security;
alter table leads enable row level security;
alter table settings enable row level security;
alter table order_seq enable row level security;
alter table rate_hits enable row level security;
revoke execute on function next_order_seq(text) from public, anon, authenticated;
