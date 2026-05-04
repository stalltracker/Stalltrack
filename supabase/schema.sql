-- ============================================================
-- StallTrack — full database schema
-- Run this in Supabase SQL Editor to initialise the database
-- ============================================================

-- Businesses (one per account)
create table if not exists businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  currency text default 'GBP',
  created_at timestamptz default now()
);

-- Products / catalogue
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  name text not null,
  barcode text,
  cost_price numeric(10,2) not null,
  sale_price numeric(10,2) not null,
  stock_qty integer default 0,
  low_stock_threshold integer default 5,
  category text,
  active boolean default true,
  created_at timestamptz default now()
);

-- Sales
create table if not exists sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  product_id uuid references products(id),
  quantity integer not null,
  sale_price numeric(10,2) not null,
  cost_price numeric(10,2) not null,
  profit numeric(10,2) generated always as (sale_price * quantity - cost_price * quantity) stored,
  source text default 'manual',
  external_ref text,
  created_at timestamptz default now()
);

-- Stock adjustments
create table if not exists stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  product_id uuid references products(id),
  delta integer not null,
  reason text,
  notes text,
  created_at timestamptz default now()
);

-- AI parsing log (Phase 3)
create table if not exists ai_parse_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete cascade,
  document_type text not null,
  raw_ai_response jsonb,
  parsed_items jsonb,
  items_matched integer default 0,
  items_unmatched integer default 0,
  status text default 'pending',
  confirmed_at timestamptz,
  created_at timestamptz default now()
);

-- ============================================================
-- Row Level Security
-- ============================================================

alter table businesses enable row level security;
alter table products enable row level security;
alter table sales enable row level security;
alter table stock_adjustments enable row level security;
alter table ai_parse_log enable row level security;

-- Businesses: owner can read/write their own
create policy "owner access" on businesses
  for all using (owner_id = auth.uid());

-- Products: owner of the business can access
create policy "business member" on products
  for all using (
    business_id in (select id from businesses where owner_id = auth.uid())
  );

-- Sales: same
create policy "business member" on sales
  for all using (
    business_id in (select id from businesses where owner_id = auth.uid())
  );

-- Stock adjustments: same
create policy "business member" on stock_adjustments
  for all using (
    business_id in (select id from businesses where owner_id = auth.uid())
  );

-- AI parse log: same
create policy "business member" on ai_parse_log
  for all using (
    business_id in (select id from businesses where owner_id = auth.uid())
  );

-- ============================================================
-- Stored procedures for atomic stock changes
-- ============================================================

create or replace function decrement_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql as $$
begin
  update products set stock_qty = stock_qty - p_quantity where id = p_product_id;
end;
$$;

create or replace function increment_stock(p_product_id uuid, p_quantity integer)
returns void language plpgsql as $$
begin
  update products set stock_qty = stock_qty + p_quantity where id = p_product_id;
end;
$$;

-- ============================================================
-- Indexes for performance
-- ============================================================

create index if not exists idx_products_business_id on products(business_id);
create index if not exists idx_products_barcode on products(barcode) where barcode is not null;
create index if not exists idx_sales_business_id on sales(business_id);
create index if not exists idx_sales_created_at on sales(business_id, created_at desc);
create index if not exists idx_sales_external_ref on sales(external_ref) where external_ref is not null;
create index if not exists idx_stock_adjustments_product on stock_adjustments(product_id);
