-- Rascunhos de notas fiscais (preparação de dados; a emissão fica para a fase 2).

create table public.invoice_drafts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  sale_id uuid not null,
  type text not null check (type in ('nfse', 'nfe')),
  payload jsonb not null,
  errors jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'ready')),
  updated_at timestamptz not null default now(),
  unique (sale_id, type),
  foreign key (company_id, sale_id) references public.sales (company_id, id) on delete cascade
);

alter table public.invoice_drafts enable row level security;
create policy invoice_drafts_select on public.invoice_drafts for select to authenticated using (public.is_staff(company_id));
create policy invoice_drafts_write on public.invoice_drafts for all to authenticated
  using (public.has_role(company_id, '{owner,admin,finance,sales}'))
  with check (public.has_role(company_id, '{owner,admin,finance,sales}'));

grant select, insert, update, delete on all tables in schema public to authenticated;
