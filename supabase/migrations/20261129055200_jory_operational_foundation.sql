
-- Jory operational and virtual-lab foundation.
-- Additive migration: preserves the legacy jory_business_data JSON snapshot.
-- Run once per environment after the organization/membership schema exists.

create table if not exists public.jory_system_backups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.jory_organizations(id) on delete cascade,
  backup_type text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);
alter table public.jory_system_backups enable row level security;

create table if not exists public.jory_products (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 sku text, name text not null, category text, unit text not null default 'piece',
 description text, min_stock numeric(18,3) not null default 0 check(min_stock>=0),
 is_active boolean not null default true, metadata jsonb not null default '{}'::jsonb,
 created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(organization_id,sku)
);
create index if not exists jory_products_org_name_idx on public.jory_products(organization_id,name);
create index if not exists jory_products_created_by_idx on public.jory_products(created_by);

create table if not exists public.jory_inventory_movements (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 product_id uuid not null references public.jory_products(id),
 movement_type text not null check(movement_type in ('opening','purchase','sale','production_in','production_out','adjustment','waste','return')),
 quantity numeric(18,3) not null check(quantity>0), unit_cost numeric(18,4) check(unit_cost is null or unit_cost>=0),
 reference_type text, reference_id uuid, notes text, occurred_at timestamptz not null default now(),
 created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists jory_inventory_org_date_idx on public.jory_inventory_movements(organization_id,occurred_at desc);
create index if not exists jory_inventory_product_date_idx on public.jory_inventory_movements(product_id,occurred_at desc);
create index if not exists jory_inventory_created_by_idx on public.jory_inventory_movements(created_by);

create table if not exists public.jory_sales (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 sale_number text, customer_name text, sale_date timestamptz not null default now(),
 subtotal numeric(18,2) not null default 0 check(subtotal>=0),
 discount numeric(18,2) not null default 0 check(discount>=0),
 total numeric(18,2) not null default 0 check(total>=0), currency text not null default 'SDG',
 payment_status text not null default 'paid' check(payment_status in ('unpaid','partial','paid','refunded')),
 notes text, created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 unique(organization_id,sale_number)
);
create index if not exists jory_sales_org_date_idx on public.jory_sales(organization_id,sale_date desc);
create index if not exists jory_sales_created_by_idx on public.jory_sales(created_by);

create table if not exists public.jory_sale_items (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 sale_id uuid not null references public.jory_sales(id) on delete cascade,
 product_id uuid not null references public.jory_products(id),
 quantity numeric(18,3) not null check(quantity>0), unit_price numeric(18,2) not null check(unit_price>=0),
 line_total numeric(18,2) not null check(line_total>=0), created_at timestamptz not null default now()
);
create index if not exists jory_sale_items_sale_idx on public.jory_sale_items(sale_id);
create index if not exists jory_sale_items_org_idx on public.jory_sale_items(organization_id);
create index if not exists jory_sale_items_product_idx on public.jory_sale_items(product_id);

create table if not exists public.jory_purchases (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 purchase_number text, supplier_name text, purchase_date timestamptz not null default now(),
 subtotal numeric(18,2) not null default 0 check(subtotal>=0), total numeric(18,2) not null default 0 check(total>=0),
 currency text not null default 'SDG', payment_status text not null default 'paid' check(payment_status in ('unpaid','partial','paid')),
 notes text, created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 unique(organization_id,purchase_number)
);
create index if not exists jory_purchases_org_date_idx on public.jory_purchases(organization_id,purchase_date desc);
create index if not exists jory_purchases_created_by_idx on public.jory_purchases(created_by);

create table if not exists public.jory_purchase_items (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 purchase_id uuid not null references public.jory_purchases(id) on delete cascade,
 product_id uuid not null references public.jory_products(id),
 quantity numeric(18,3) not null check(quantity>0), unit_cost numeric(18,4) not null check(unit_cost>=0),
 line_total numeric(18,2) not null check(line_total>=0), created_at timestamptz not null default now()
);
create index if not exists jory_purchase_items_purchase_idx on public.jory_purchase_items(purchase_id);
create index if not exists jory_purchase_items_org_idx on public.jory_purchase_items(organization_id);
create index if not exists jory_purchase_items_product_idx on public.jory_purchase_items(product_id);

create table if not exists public.jory_expenses (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 expense_date timestamptz not null default now(), category text not null, description text,
 amount numeric(18,2) not null check(amount>0), currency text not null default 'SDG',
 payment_method text, reference_number text, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists jory_expenses_org_date_idx on public.jory_expenses(organization_id,expense_date desc);
create index if not exists jory_expenses_created_by_idx on public.jory_expenses(created_by);

create table if not exists public.jory_production_batches (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 batch_number text, product_id uuid references public.jory_products(id),
 planned_quantity numeric(18,3), actual_quantity numeric(18,3), unit text not null default 'kg',
 start_at timestamptz, end_at timestamptz,
 status text not null default 'planned' check(status in ('planned','running','completed','rejected','cancelled')),
 process_parameters jsonb not null default '{}'::jsonb, losses numeric(18,3) not null default 0 check(losses>=0),
 notes text, created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 unique(organization_id,batch_number)
);
create index if not exists jory_batches_org_date_idx on public.jory_production_batches(organization_id,start_at desc);
create index if not exists jory_batches_created_by_idx on public.jory_production_batches(created_by);
create index if not exists jory_batches_product_idx on public.jory_production_batches(product_id);

create table if not exists public.jory_quality_tests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 product_id uuid references public.jory_products(id),
 batch_id uuid references public.jory_production_batches(id) on delete set null,
 test_date timestamptz not null default now(), test_name text not null, parameter text not null,
 result_value numeric(18,6), result_text text, unit text, specification_min numeric(18,6), specification_max numeric(18,6),
 status text not null default 'pending' check(status in ('pending','pass','fail','conditional')),
 method_reference text, notes text, tested_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists jory_quality_org_date_idx on public.jory_quality_tests(organization_id,test_date desc);
create index if not exists jory_quality_product_idx on public.jory_quality_tests(product_id);
create index if not exists jory_quality_batch_idx on public.jory_quality_tests(batch_id);
create index if not exists jory_quality_tested_by_idx on public.jory_quality_tests(tested_by);

create table if not exists public.jory_formulations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 name text not null, product_id uuid references public.jory_products(id), version integer not null default 1 check(version>0),
 ingredients jsonb not null default '[]'::jsonb check(jsonb_typeof(ingredients)='array'),
 process_steps jsonb not null default '[]'::jsonb check(jsonb_typeof(process_steps)='array'),
 target_specifications jsonb not null default '{}'::jsonb, estimated_cost numeric(18,4),
 status text not null default 'draft' check(status in ('draft','testing','approved','archived')),
 source_notes text, created_by uuid references auth.users(id), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(organization_id,name,version)
);
create index if not exists jory_formulations_created_by_idx on public.jory_formulations(created_by);
create index if not exists jory_formulations_product_idx on public.jory_formulations(product_id);

create table if not exists public.jory_import_batches (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 source text not null check(source in ('chatgpt','csv','json','manual','api')),
 status text not null default 'pending_review' check(status in ('pending_review','approved','rejected','imported','failed')),
 payload jsonb not null, validation_report jsonb not null default '{}'::jsonb,
 reviewed_by uuid references auth.users(id), reviewed_at timestamptz, imported_at timestamptz,
 created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists jory_import_batches_org_idx on public.jory_import_batches(organization_id);
create index if not exists jory_import_batches_created_by_idx on public.jory_import_batches(created_by);
create index if not exists jory_import_batches_reviewed_by_idx on public.jory_import_batches(reviewed_by);

create table if not exists public.jory_lab_experiments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 title text not null, experiment_type text not null check(experiment_type in ('formulation','process_simulation','quality_analysis','shelf_life','costing','literature_review','other')),
 product_id uuid references public.jory_products(id), inputs jsonb not null default '{}'::jsonb,
 assumptions jsonb not null default '{}'::jsonb, results jsonb not null default '{}'::jsonb,
 status text not null default 'draft' check(status in ('draft','running','completed','reviewed','rejected')),
 evidence_urls jsonb not null default '[]'::jsonb check(jsonb_typeof(evidence_urls)='array'),
 limitations text, reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
 created_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists jory_lab_org_date_idx on public.jory_lab_experiments(organization_id,created_at desc);
create index if not exists jory_lab_created_by_idx on public.jory_lab_experiments(created_by);
create index if not exists jory_lab_reviewed_by_idx on public.jory_lab_experiments(reviewed_by);
create index if not exists jory_lab_product_idx on public.jory_lab_experiments(product_id);

create table if not exists public.jory_research_sources (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.jory_organizations(id) on delete cascade,
 name text not null, publisher text not null,
 source_type text not null check(source_type in ('open_dataset','api','scientific_database','guideline','reference')),
 url text not null, license text, access_mode text not null default 'web' check(access_mode in ('web','api','download')),
 requires_api_key boolean not null default false, api_documentation_url text, coverage text, notes text,
 is_active boolean not null default true, created_at timestamptz not null default now(), unique(organization_id,name)
);

do $$
declare t text;
begin
 foreach t in array array[
  'jory_products','jory_inventory_movements','jory_sales','jory_sale_items','jory_purchases',
  'jory_purchase_items','jory_expenses','jory_production_batches','jory_quality_tests',
  'jory_formulations','jory_import_batches','jory_lab_experiments','jory_research_sources'
 ] loop
  execute format('alter table public.%I enable row level security',t);
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t||'_read_members') then
   execute format('create policy %I on public.%I for select to authenticated using (private.jory_is_member(organization_id))',t||'_read_members',t);
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t||'_insert_admin') then
   execute format('create policy %I on public.%I for insert to authenticated with check (private.jory_is_admin(organization_id))',t||'_insert_admin',t);
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t||'_update_admin') then
   execute format('create policy %I on public.%I for update to authenticated using (private.jory_is_admin(organization_id)) with check (private.jory_is_admin(organization_id))',t||'_update_admin',t);
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t||'_delete_admin') then
   execute format('create policy %I on public.%I for delete to authenticated using (private.jory_is_admin(organization_id))',t||'_delete_admin',t);
  end if;
 end loop;
end $$;

do $$
begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='jory_system_backups' and policyname='jory_system_backups_read_admin') then
  create policy jory_system_backups_read_admin on public.jory_system_backups for select to authenticated
   using (organization_id is not null and private.jory_is_admin(organization_id));
 end if;
end $$;
