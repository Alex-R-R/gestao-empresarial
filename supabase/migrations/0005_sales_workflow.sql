-- Aprovação e cancelamento de vendas: gera contas a receber e movimenta estoque numa transação só.

create or replace function public.approve_sale(sale uuid, installments int, first_due date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.sales%rowtype;
  total bigint;
  base bigint;
  rest bigint;
  cat uuid;
  i int;
begin
  select * into s from public.sales where id = sale for update;
  if not found or not public.has_role(s.company_id, '{owner,admin,sales}') then
    raise exception 'Sem permissão para aprovar esta venda' using errcode = '42501';
  end if;
  if s.status <> 'quote' then
    raise exception 'Só orçamentos podem ser aprovados';
  end if;
  if installments < 1 or installments > 120 then
    raise exception 'Número de parcelas inválido';
  end if;

  select greatest(0, coalesce(sum(total_cents), 0) - s.discount_cents) into total
  from public.sale_items where sale_id = sale;

  select c.id into cat from public.categories c
  where c.company_id = s.company_id and c.kind = 'income' and c.name = case
    when exists (select 1 from public.sale_items it join public.products p on p.id = it.product_id
                 where it.sale_id = sale and p.kind = 'product') then 'Venda de produtos'
    else 'Prestação de serviços' end
  limit 1;

  if total > 0 then
    base := total / installments;
    rest := total - base * installments;
    for i in 1..installments loop
      insert into public.financial_entries
        (company_id, kind, description, contact_id, category_id, amount_cents, due_date, competence_date, sale_id, installment, installments)
      values
        (s.company_id, 'receivable',
         'Venda nº ' || s.number || case when installments > 1 then ' (' || i || '/' || installments || ')' else '' end,
         s.contact_id, cat, base + case when i <= rest then 1 else 0 end,
         (first_due + make_interval(months => i - 1))::date, s.issue_date, sale, i, installments);
    end loop;
  end if;

  insert into public.stock_movements (company_id, product_id, quantity, reason, sale_id, unit_cost_cents, occurred_at)
  select s.company_id, it.product_id, -it.quantity, 'sale', sale, p.cost_cents, current_date
  from public.sale_items it join public.products p on p.id = it.product_id
  where it.sale_id = sale and p.track_stock;

  update public.sales set status = 'order', total_cents = total, approved_at = now() where id = sale;
end $$;

create or replace function public.cancel_sale(sale uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.sales%rowtype;
begin
  select * into s from public.sales where id = sale for update;
  if not found or not public.has_role(s.company_id, '{owner,admin,sales}') then
    raise exception 'Sem permissão para cancelar esta venda' using errcode = '42501';
  end if;
  if s.status not in ('quote', 'order') then
    raise exception 'Esta venda não pode ser cancelada';
  end if;
  if exists (select 1 from public.financial_entries where sale_id = sale and paid_cents > 0) then
    raise exception 'Há parcela já recebida. Estorne o recebimento antes de cancelar.';
  end if;
  delete from public.financial_entries where sale_id = sale;
  delete from public.stock_movements where sale_id = sale;
  update public.sales set status = 'cancelled' where id = sale;
end $$;
