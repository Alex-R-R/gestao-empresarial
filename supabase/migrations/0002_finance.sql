-- Contatos e financeiro: contas bancárias, categorias (com grupo do DRE), títulos e extrato.

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null default 'customer' check (kind in ('customer', 'supplier', 'both')),
  name text not null check (length(trim(name)) > 0),
  document text,
  email text,
  phone text,
  municipal_registration text,
  state_registration text,
  address jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create index contacts_company_idx on public.contacts (company_id, name);

alter table public.memberships
  add constraint memberships_contact_fk foreign key (company_id, contact_id) references public.contacts (company_id, id);

create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  bank_code text,
  agency text,
  account_number text,
  initial_balance_cents bigint not null default 0,
  initial_balance_date date not null default current_date,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);

create type public.dre_group as enum (
  'receita_bruta', 'deducoes', 'custos', 'despesas_operacionais',
  'receitas_financeiras', 'despesas_financeiras', 'impostos_lucro'
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  name text not null,
  dre_group public.dre_group not null,
  archived boolean not null default false,
  unique (company_id, id),
  unique (company_id, kind, name)
);

create table public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null check (kind in ('receivable', 'payable')),
  description text not null,
  contact_id uuid,
  category_id uuid,
  bank_account_id uuid,
  amount_cents bigint not null check (amount_cents > 0),
  due_date date not null,
  competence_date date not null default current_date,
  paid_cents bigint not null default 0 check (paid_cents >= 0),
  paid_at date,
  sale_id uuid,
  installment int not null default 1,
  installments int not null default 1,
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, contact_id) references public.contacts (company_id, id),
  foreign key (company_id, category_id) references public.categories (company_id, id),
  foreign key (company_id, bank_account_id) references public.bank_accounts (company_id, id),
  check (installment between 1 and installments)
);
create index financial_entries_due_idx on public.financial_entries (company_id, kind, due_date);
create index financial_entries_competence_idx on public.financial_entries (company_id, competence_date);

create table public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  bank_account_id uuid not null,
  fitid text not null,
  posted_at date not null,
  amount_cents bigint not null,
  memo text,
  entry_id uuid,
  ignored boolean not null default false,
  created_at timestamptz not null default now(),
  unique (bank_account_id, fitid),
  foreign key (company_id, bank_account_id) references public.bank_accounts (company_id, id) on delete cascade,
  foreign key (company_id, entry_id) references public.financial_entries (company_id, id) on delete set null (entry_id)
);
create index bank_transactions_account_idx on public.bank_transactions (company_id, bank_account_id, posted_at);

alter table public.contacts enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.categories enable row level security;
alter table public.financial_entries enable row level security;
alter table public.bank_transactions enable row level security;

create policy contacts_select on public.contacts for select to authenticated
  using (public.is_staff(company_id) or id = public.client_contact(company_id));
create policy contacts_write on public.contacts for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance,sales}'))
  with check (public.has_role(company_id, '{owner,admin,finance,sales}'));

create policy bank_accounts_select on public.bank_accounts for select to authenticated using (public.is_staff(company_id));
create policy bank_accounts_write on public.bank_accounts for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance}')) with check (public.has_role(company_id, '{owner,admin,finance}'));

create policy categories_select on public.categories for select to authenticated using (public.is_staff(company_id));
create policy categories_write on public.categories for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance}')) with check (public.has_role(company_id, '{owner,admin,finance}'));

create policy entries_select on public.financial_entries for select to authenticated
  using (public.is_staff(company_id) or (kind = 'receivable' and contact_id = public.client_contact(company_id)));
create policy entries_write on public.financial_entries for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance}')) with check (public.has_role(company_id, '{owner,admin,finance}'));

create policy bank_tx_select on public.bank_transactions for select to authenticated using (public.is_staff(company_id));
create policy bank_tx_write on public.bank_transactions for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance}')) with check (public.has_role(company_id, '{owner,admin,finance}'));

-- Cria uma empresa com o usuário atual como dono, uma conta "Caixa" e o plano de categorias padrão.
create or replace function public.create_company(company_name text, company_cnpj text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  cid uuid;
begin
  if uid is null then
    raise exception 'Faça login para criar uma empresa' using errcode = '42501';
  end if;
  insert into public.companies (name, cnpj) values (company_name, nullif(company_cnpj, '')) returning id into cid;
  insert into public.memberships (company_id, user_id, role) values (cid, uid, 'owner');
  insert into public.bank_accounts (company_id, name) values (cid, 'Caixa');
  insert into public.categories (company_id, kind, name, dre_group) values
    (cid, 'income', 'Prestação de serviços', 'receita_bruta'),
    (cid, 'income', 'Venda de produtos', 'receita_bruta'),
    (cid, 'income', 'Outras receitas', 'receita_bruta'),
    (cid, 'income', 'Rendimentos financeiros', 'receitas_financeiras'),
    (cid, 'expense', 'Impostos sobre vendas', 'deducoes'),
    (cid, 'expense', 'Devoluções e descontos', 'deducoes'),
    (cid, 'expense', 'Custo das mercadorias', 'custos'),
    (cid, 'expense', 'Custo dos serviços', 'custos'),
    (cid, 'expense', 'Salários e encargos', 'despesas_operacionais'),
    (cid, 'expense', 'Pró-labore', 'despesas_operacionais'),
    (cid, 'expense', 'Aluguel e condomínio', 'despesas_operacionais'),
    (cid, 'expense', 'Serviços de terceiros', 'despesas_operacionais'),
    (cid, 'expense', 'Marketing', 'despesas_operacionais'),
    (cid, 'expense', 'Despesas administrativas', 'despesas_operacionais'),
    (cid, 'expense', 'Tarifas bancárias', 'despesas_financeiras'),
    (cid, 'expense', 'Juros e multas', 'despesas_financeiras'),
    (cid, 'expense', 'IRPJ e CSLL', 'impostos_lucro');
  return cid;
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;
