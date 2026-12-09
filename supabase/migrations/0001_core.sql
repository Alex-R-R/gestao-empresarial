-- Núcleo multiempresa: empresas, perfis de acesso, usuários e convites.

create type public.app_role as enum ('owner', 'admin', 'finance', 'sales', 'accountant', 'client');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  legal_name text,
  cnpj text,
  tax_regime text not null default 'simples_nacional'
    check (tax_regime in ('mei', 'simples_nacional', 'lucro_presumido', 'lucro_real')),
  emits_nfse boolean not null default true,
  emits_nfe boolean not null default false,
  municipal_registration text,
  state_registration text,
  iss_rate numeric(5,2),
  city_ibge_code text,
  address jsonb not null default '{}'::jsonb,
  email text,
  phone text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  contact_id uuid,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  check ((role = 'client') = (contact_id is not null))
);
create index memberships_user_idx on public.memberships (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null,
  role public.app_role not null check (role <> 'owner'),
  contact_id uuid,
  created_at timestamptz not null default now(),
  unique (company_id, email)
);

-- Funções de autorização usadas pelas políticas (security definer evita recursão no RLS).
create or replace function public.has_role(company uuid, roles public.app_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.company_id = company and m.user_id = (select auth.uid()) and m.role = any (roles)
  )
$$;

create or replace function public.is_staff(company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(company, '{owner,admin,finance,sales,accountant}')
$$;

create or replace function public.client_contact(company uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.contact_id from public.memberships m
  where m.company_id = company and m.user_id = (select auth.uid()) and m.role = 'client'
$$;

create or replace function public.shares_company(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on a.company_id = b.company_id
    where a.user_id = (select auth.uid()) and b.user_id = other and a.role <> 'client'
  )
$$;

-- Novo usuário: cria perfil e aceita convites pendentes para o e-mail.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;

  insert into public.memberships (company_id, user_id, role, contact_id)
  select i.company_id, new.id, i.role, i.contact_id
  from public.invitations i where lower(i.email) = lower(new.email)
  on conflict do nothing;

  delete from public.invitations where lower(email) = lower(new.email);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Convida alguém para a empresa: vincula na hora se a conta já existe, senão guarda o convite.
create or replace function public.invite_member(company uuid, member_email text, member_role public.app_role, contact uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
begin
  if not public.has_role(company, '{owner,admin}') then
    raise exception 'Sem permissão para convidar membros' using errcode = '42501';
  end if;
  if member_role = 'owner' and not public.has_role(company, '{owner}') then
    raise exception 'Sem permissão para conceder o perfil dono' using errcode = '42501';
  end if;
  select id into existing from auth.users where lower(email) = lower(trim(member_email));
  if existing is not null then
    insert into public.memberships (company_id, user_id, role, contact_id)
    values (company, existing, member_role, contact)
    on conflict (company_id, user_id) do update set role = excluded.role, contact_id = excluded.contact_id;
    return 'linked';
  end if;
  insert into public.invitations (company_id, email, role, contact_id)
  values (company, lower(trim(member_email)), member_role, contact)
  on conflict (company_id, email) do update set role = excluded.role, contact_id = excluded.contact_id;
  return 'invited';
end $$;

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;

create policy companies_select on public.companies for select to authenticated
  using (public.has_role(id, '{owner,admin,finance,sales,accountant,client}'));
create policy companies_update on public.companies for update to authenticated
  using (public.has_role(id, '{owner,admin}')) with check (public.has_role(id, '{owner,admin}'));

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_company(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff(company_id));
create policy memberships_update on public.memberships for update to authenticated
  using (public.has_role(company_id, '{owner,admin}') and (role <> 'owner' or public.has_role(company_id, '{owner}')))
  with check (public.has_role(company_id, '{owner,admin}') and (role <> 'owner' or public.has_role(company_id, '{owner}')));
create policy memberships_delete on public.memberships for delete to authenticated
  using (public.has_role(company_id, '{owner,admin}') and role <> 'owner' and user_id <> (select auth.uid()));

create policy invitations_all on public.invitations for all to authenticated
  using (public.has_role(company_id, '{owner,admin}')) with check (public.has_role(company_id, '{owner,admin}'));

grant select, insert, update, delete on all tables in schema public to authenticated;
