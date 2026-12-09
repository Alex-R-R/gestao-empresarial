-- Correções da revisão: convites seguros, financeiro fechado para vendas, conciliação atômica,
-- relatórios agregados no banco (sem o limite de 1000 linhas da API).

-- Convites: perfil cliente exige contato da mesma empresa.
alter table public.invitations
  add constraint invitations_client_contact check ((role = 'client') = (contact_id is not null)),
  add constraint invitations_contact_fk foreign key (company_id, contact_id) references public.contacts (company_id, id) on delete cascade;

create or replace function public.invite_member(company uuid, member_email text, member_role public.app_role, contact uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  existing uuid;
  current_role public.app_role;
begin
  if not public.has_role(company, '{owner,admin}') then
    raise exception 'Sem permissão para convidar membros' using errcode = '42501';
  end if;
  if member_role = 'owner' and not public.has_role(company, '{owner}') then
    raise exception 'Sem permissão para conceder o perfil dono' using errcode = '42501';
  end if;
  if (member_role = 'client') <> (contact is not null) then
    raise exception 'O perfil Cliente precisa estar ligado a um cliente cadastrado (e só ele).';
  end if;
  if contact is not null and not exists (select 1 from public.contacts where id = contact and company_id = company) then
    raise exception 'Cliente não encontrado nesta empresa.';
  end if;

  select id into existing from auth.users where lower(email) = lower(trim(member_email));
  if existing is not null then
    select m.role into current_role from public.memberships m where m.company_id = company and m.user_id = existing;
    if current_role = 'owner' and member_role <> 'owner' then
      if not public.has_role(company, '{owner}') then
        raise exception 'Só o dono pode alterar o perfil de outro dono' using errcode = '42501';
      end if;
      if (select count(*) from public.memberships where company_id = company and role = 'owner') = 1 then
        raise exception 'A empresa precisa de pelo menos um dono';
      end if;
    end if;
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

-- Cadastro nunca falha por causa de um convite: cada convite é aceito isoladamente.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  inv record;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;

  for inv in select * from public.invitations where lower(email) = lower(new.email) loop
    begin
      insert into public.memberships (company_id, user_id, role, contact_id)
      values (inv.company_id, new.id, inv.role, inv.contact_id)
      on conflict do nothing;
    exception when others then
      null; -- convite inválido é descartado
    end;
  end loop;
  delete from public.invitations where lower(email) = lower(new.email);
  return new;
end $$;

-- Dono não pode ser rebaixado por admin nem a empresa ficar sem dono.
drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
  using (public.has_role(company_id, '{owner,admin}') and (role <> 'owner' or public.has_role(company_id, '{owner}')))
  with check (public.has_role(company_id, '{owner,admin}') and (role <> 'owner' or public.has_role(company_id, '{owner}')));

create or replace function public.keep_one_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (select 1 from public.memberships where company_id = old.company_id and role = 'owner' and user_id <> old.user_id) then
    raise exception 'A empresa precisa de pelo menos um dono';
  end if;
  return coalesce(new, old);
end $$;
create trigger memberships_keep_owner before update or delete on public.memberships
  for each row execute function public.keep_one_owner();

-- Financeiro: só dono, admin, financeiro e contador leem (cliente vê as próprias cobranças).
create or replace function public.can_read_finance(company uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(company, '{owner,admin,finance,accountant}')
$$;

drop policy bank_accounts_select on public.bank_accounts;
create policy bank_accounts_select on public.bank_accounts for select to authenticated using (public.can_read_finance(company_id));
drop policy categories_select on public.categories;
create policy categories_select on public.categories for select to authenticated using (public.can_read_finance(company_id));
drop policy bank_tx_select on public.bank_transactions;
create policy bank_tx_select on public.bank_transactions for select to authenticated using (public.can_read_finance(company_id));
drop policy entries_select on public.financial_entries;
create policy entries_select on public.financial_entries for select to authenticated
  using (public.can_read_finance(company_id) or (kind = 'receivable' and contact_id = public.client_contact(company_id)));

-- Estoque: vendas só lê; movimentações manuais por dono e admin (vendas aprovadas movimentam via approve_sale).
drop policy stock_write on public.stock_movements;
create policy stock_write on public.stock_movements for all to authenticated
  using (public.has_role(company_id, '{owner,admin}')) with check (public.has_role(company_id, '{owner,admin}'));

-- Títulos: pago nunca passa do valor; saldo em aberto como coluna para filtrar no banco.
alter table public.financial_entries
  add constraint financial_entries_paid_le_amount check (paid_cents <= amount_cents),
  add column open_cents bigint generated always as (amount_cents - paid_cents) stored;
create index financial_entries_open_idx on public.financial_entries (company_id, kind, due_date) where open_cents > 0;

-- Conciliação atômica: trava transação e título, exige transação pendente e sentido compatível.
create or replace function public.reconcile_transaction(tx uuid, entry uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  t public.bank_transactions%rowtype;
  e public.financial_entries%rowtype;
begin
  select * into t from public.bank_transactions where id = tx for update;
  if not found then raise exception 'Movimentação não encontrada'; end if;
  if t.entry_id is not null or t.ignored then raise exception 'Esta movimentação já foi conciliada'; end if;
  select * into e from public.financial_entries where id = entry and company_id = t.company_id for update;
  if not found then raise exception 'Lançamento não encontrado'; end if;
  if (t.amount_cents > 0) <> (e.kind = 'receivable') then
    raise exception 'O sentido da movimentação não bate com o lançamento (entrada com a receber, saída com a pagar)';
  end if;
  if e.paid_cents + abs(t.amount_cents) > e.amount_cents then
    raise exception 'O valor do extrato é maior que o saldo em aberto do lançamento';
  end if;
  update public.financial_entries
    set paid_cents = paid_cents + abs(t.amount_cents), paid_at = t.posted_at, bank_account_id = t.bank_account_id
    where id = entry;
  update public.bank_transactions set entry_id = entry where id = tx;
end $$;

create or replace function public.create_entry_from_transaction(tx uuid, entry_description text, category uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  t public.bank_transactions%rowtype;
  new_id uuid;
begin
  select * into t from public.bank_transactions where id = tx for update;
  if not found then raise exception 'Movimentação não encontrada'; end if;
  if t.entry_id is not null or t.ignored then raise exception 'Esta movimentação já foi conciliada'; end if;
  insert into public.financial_entries
    (company_id, kind, description, category_id, bank_account_id, amount_cents, paid_cents, due_date, competence_date, paid_at)
  values
    (t.company_id, case when t.amount_cents > 0 then 'receivable' else 'payable' end,
     coalesce(nullif(trim(entry_description), ''), t.memo, 'Lançamento do extrato'), category, t.bank_account_id,
     abs(t.amount_cents), abs(t.amount_cents), t.posted_at, t.posted_at, t.posted_at)
  returning id into new_id;
  update public.bank_transactions set entry_id = new_id where id = tx;
  return new_id;
end $$;

-- DRE agregado por mês, grupo e categoria (RLS aplicado: security invoker).
create or replace function public.dre_summary(company uuid, date_from date, date_to date)
returns table (month date, kind text, dre_group public.dre_group, category_name text, cents bigint)
language sql stable security invoker set search_path = '' as $$
  select date_trunc('month', e.competence_date)::date, e.kind, c.dre_group, c.name, sum(e.amount_cents)::bigint
  from public.financial_entries e left join public.categories c on c.id = e.category_id
  where e.company_id = company and e.competence_date between date_from and date_to
  group by 1, 2, 3, 4
$$;

-- Fluxos de caixa agregados por dia: realizado na data do pagamento, previsto no vencimento.
create or replace function public.cashflow_flows(company uuid)
returns table (flow_date date, kind text, realized boolean, cents bigint)
language sql stable security invoker set search_path = '' as $$
  select paid_at, kind, true, sum(paid_cents)::bigint from public.financial_entries
    where company_id = company and paid_cents > 0 and paid_at is not null group by 1, 2
  union all
  select due_date, kind, false, sum(open_cents)::bigint from public.financial_entries
    where company_id = company and open_cents > 0 group by 1, 2
$$;
