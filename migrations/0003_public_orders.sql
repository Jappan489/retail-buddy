-- Public storefront catalog & live customer orders shared between
-- Retail Buddy (shop app) and customer-app (customer website).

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
create index if not exists public_shop_order_shop_idx on public_shop_order (shop_code, created_at desc);
