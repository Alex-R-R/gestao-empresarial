-- Produtos, estoque, orçamentos e vendas.

create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null default 'product' check (kind in ('product', 'service')),
  sku text,
  name text not null check (length(trim(name)) > 0),
  unit text not null default 'UN',
  price_cents bigint not null default 0 check (price_cents >= 0),
  cost_cents bigint not null default 0 check (cost_cents >= 0),
  ncm text,
  cfop text,
  cest text,
  origin text default '0',
  service_code text,
  track_stock boolean not null default true,
  min_stock numeric(14,3) not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, sku)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  product_id uuid not null,
  quantity numeric(14,3) not null check (quantity <> 0),
  reason text not null check (reason in ('purchase', 'sale', 'adjustment', 'return', 'initial')),
  unit_cost_cents bigint,
  sale_id uuid,
  notes text,
  occurred_at date not null default current_date,
  created_at timestamptz not null default now(),
  foreign key (company_id, product_id) references public.products (company_id, id) on delete cascade
);
create index stock_movements_product_idx on public.stock_movements (company_id, product_id);

create view public.product_stock with (security_invoker = true) as
  select p.company_id, p.id as product_id, coalesce(sum(m.quantity), 0)::numeric(14,3) as quantity
  from public.products p left join public.stock_movements m on m.product_id = p.id
  group by p.company_id, p.id;

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  number int not null,
  contact_id uuid not null,
  status text not null default 'quote' check (status in ('quote', 'order', 'done', 'cancelled')),
  issue_date date not null default current_date,
  valid_until date,
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  total_cents bigint not null default 0,
  payment_terms text,
  notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, number),
  foreign key (company_id, contact_id) references public.contacts (company_id, id)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  sale_id uuid not null,
  product_id uuid,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  total_cents bigint not null,
  position int not null default 0,
  foreign key (company_id, sale_id) references public.sales (company_id, id) on delete cascade,
  foreign key (company_id, product_id) references public.products (company_id, id)
);

alter table public.financial_entries
  add constraint financial_entries_sale_fk foreign key (company_id, sale_id) references public.sales (company_id, id) on delete set null (sale_id);
alter table public.stock_movements
  add constraint stock_movements_sale_fk foreign key (company_id, sale_id) references public.sales (company_id, id) on delete set null (sale_id);

-- Numeração sequencial por empresa.
create or replace function public.set_sale_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.number is null then
    perform pg_advisory_xact_lock(hashtext('sale_number:' || new.company_id::text));
    select coalesce(max(number), 0) + 1 into new.number from public.sales where company_id = new.company_id;
  end if;
  return new;
end $$;
create trigger sales_number before insert on public.sales for each row execute function public.set_sale_number();

alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

create policy products_select on public.products for select to authenticated using (public.is_staff(company_id));
create policy products_write on public.products for all to authenticated
  using (public.has_role(company_id, '{owner,admin,sales}')) with check (public.has_role(company_id, '{owner,admin,sales}'));

create policy stock_select on public.stock_movements for select to authenticated using (public.is_staff(company_id));
create policy stock_write on public.stock_movements for all to authenticated
  using (public.has_role(company_id, '{owner,admin,sales}')) with check (public.has_role(company_id, '{owner,admin,sales}'));

create policy sales_select on public.sales for select to authenticated
  using (public.is_staff(company_id) or contact_id = public.client_contact(company_id));
create policy sales_write on public.sales for all to authenticated
  using (public.has_role(company_id, '{owner,admin,sales}')) with check (public.has_role(company_id, '{owner,admin,sales}'));

create policy sale_items_select on public.sale_items for select to authenticated
  using (public.is_staff(company_id) or exists (
    select 1 from public.sales s where s.id = sale_id and s.contact_id = public.client_contact(s.company_id)));
create policy sale_items_write on public.sale_items for all to authenticated
  using (public.has_role(company_id, '{owner,admin,sales}')) with check (public.has_role(company_id, '{owner,admin,sales}'));

grant select, insert, update, delete on all tables in schema public to authenticated;
