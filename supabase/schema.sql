-- Run this once in your Supabase project's SQL Editor
-- (https://supabase.com/dashboard -> SQL Editor -> New Query)

create table if not exists public_shop_config (
  shop_code text primary key,
  shop_name text not null,
  tagline text not null default '',
  address text not null default '',
  city text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  hours text not null default '',
  products_json text not null default '[]',
  updated_at timestamptz not null default now()
);

create table if not exists public_shop_order (
  id text primary key,
  shop_code text not null,
  customer_name text not null,
  customer_phone text not null default '',
  note text not null default '',
  fulfillment text not null default 'pickup',
  lines_json text not null default '[]',
  total numeric not null default 0,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create index if not exists public_shop_order_shop_idx
  on public_shop_order (shop_code, created_at desc);

-- Allow the Shop APK and Customer APK to read/write via Supabase Anon Key
alter table public_shop_config enable row level security;
alter table public_shop_order enable row level security;

drop policy if exists "public_shop_config_all" on public_shop_config;
create policy "public_shop_config_all"
  on public_shop_config for all
  using (true) with check (true);

drop policy if exists "public_shop_order_all" on public_shop_order;
create policy "public_shop_order_all"
  on public_shop_order for all
  using (true) with check (true);

grant select, insert, update, delete on table public_shop_config, public_shop_order to anon, authenticated;
