"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { todayISO } from "@/lib/dates";
import { cents, int, isISODate, optStr, str } from "@/lib/forms";
import { saleTotals } from "@/lib/sales/sales";
import { done, fail, requirePermission } from "@/lib/session";

type ItemPayload = { product_id: string | null; description: string; quantity: number; unit_price_cents: number; discount_cents: number };

function parseItems(raw: string): ItemPayload[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data
    .map((i) => ({
      product_id: typeof i.product_id === "string" && i.product_id ? i.product_id : null,
      description: String(i.description ?? "").trim(),
      quantity: Number(i.quantity),
      unit_price_cents: Math.round(Number(i.unit_price_cents)),
      discount_cents: Math.max(0, Math.round(Number(i.discount_cents) || 0)),
    }))
    .filter((i) => i.description && i.quantity > 0 && Number.isFinite(i.quantity) && i.unit_price_cents >= 0);
}

export async function saveSale(companyId: string, saleId: string | null, formData: FormData) {
  const back = saleId ? `/${companyId}/vendas/${saleId}` : `/${companyId}/vendas/nova`;
  const { supabase } = await requirePermission(companyId, "sales:write", back);
  const items = parseItems(str(formData, "items"));
  const contactId = str(formData, "contact_id");
  const discount = cents(formData, "discount") ?? 0;
  if (!contactId) fail(back, "Escolha o cliente.");
  if (items.length === 0) fail(back, "Adicione pelo menos um item com descrição, quantidade e preço.");
  const totals = saleTotals(items.map((i) => ({ quantity: i.quantity, unitPriceCents: i.unit_price_cents, discountCents: i.discount_cents })), discount);

  const saleRow = {
    company_id: companyId,
    contact_id: contactId,
    issue_date: isISODate(str(formData, "issue_date")) ? str(formData, "issue_date") : todayISO(),
    valid_until: isISODate(str(formData, "valid_until")) ? str(formData, "valid_until") : null,
    discount_cents: discount,
    total_cents: totals.total,
    payment_terms: optStr(formData, "payment_terms"),
    notes: optStr(formData, "notes"),
  };

  let id = saleId;
  if (id) {
    const { data: current } = await supabase.from("sales").select("status").eq("id", id).single();
    if (current?.status !== "quote") fail(back, "Só é possível editar orçamentos. Cancele o pedido e crie outro se precisar mudar.");
    const { error } = await supabase.from("sales").update(saleRow).eq("id", id);
    if (error) fail(back, "Não foi possível salvar: " + error.message);
    await supabase.from("sale_items").delete().eq("sale_id", id);
  } else {
    const { data, error } = await supabase.from("sales").insert(saleRow).select("id").single();
    if (error || !data) fail(back, "Não foi possível criar o orçamento: " + error?.message);
    id = data.id as string;
  }
  const { error: itemsError } = await supabase.from("sale_items").insert(
    items.map((i, position) => ({ ...i, company_id: companyId, sale_id: id, total_cents: totals.itemsTotal[position], position })),
  );
  if (itemsError) {
    if (!saleId) await supabase.from("sales").delete().eq("id", id);
    fail(back, "Não foi possível salvar os itens: " + itemsError.message);
  }
  revalidatePath(`/${companyId}/vendas`);
  if (!saleId) redirect(`/${companyId}/vendas/${id}?ok=${encodeURIComponent("Orçamento criado.")}`);
  done(back, "Orçamento salvo.");
}

export async function approveSale(companyId: string, saleId: string, formData: FormData) {
  const back = `/${companyId}/vendas/${saleId}`;
  const { supabase } = await requirePermission(companyId, "sales:write", back);
  const n = Math.min(Math.max(int(formData, "installments", 1), 1), 120);
  const firstDue = isISODate(str(formData, "first_due")) ? str(formData, "first_due") : todayISO();
  const { error } = await supabase.rpc("approve_sale", { sale: saleId, installments: n, first_due: firstDue });
  if (error) fail(back, error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(back, n > 1 ? `Pedido aprovado. ${n} parcelas lançadas em contas a receber.` : "Pedido aprovado e lançado em contas a receber.");
}

export async function cancelSale(companyId: string, saleId: string) {
  const back = `/${companyId}/vendas/${saleId}`;
  const { supabase } = await requirePermission(companyId, "sales:write", back);
  const { error } = await supabase.rpc("cancel_sale", { sale: saleId });
  if (error) fail(back, error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Venda cancelada. Parcelas e baixa de estoque foram desfeitas.");
}

export async function completeSale(companyId: string, saleId: string) {
  const back = `/${companyId}/vendas/${saleId}`;
  const { supabase } = await requirePermission(companyId, "sales:write", back);
  const { error } = await supabase.from("sales").update({ status: "done" }).eq("id", saleId).eq("status", "order");
  if (error) fail(back, "Não foi possível concluir.");
  revalidatePath(`/${companyId}/vendas`);
  done(back, "Venda concluída.");
}

export async function duplicateSale(companyId: string, saleId: string) {
  const back = `/${companyId}/vendas/${saleId}`;
  const { supabase } = await requirePermission(companyId, "sales:write", back);
  const { data: s } = await supabase.from("sales").select("*, items:sale_items(*)").eq("id", saleId).single();
  if (!s) fail(back, "Venda não encontrada.");
  const { data: copy, error } = await supabase
    .from("sales")
    .insert({ company_id: companyId, contact_id: s.contact_id, discount_cents: s.discount_cents, total_cents: s.total_cents, payment_terms: s.payment_terms, notes: s.notes })
    .select("id")
    .single();
  if (error || !copy) fail(back, "Não foi possível duplicar.");
  await supabase.from("sale_items").insert(
    (s.items as Record<string, unknown>[]).map((i) => ({
      company_id: companyId,
      sale_id: copy.id,
      product_id: i.product_id,
      description: i.description,
      quantity: i.quantity,
      unit_price_cents: i.unit_price_cents,
      discount_cents: i.discount_cents,
      total_cents: i.total_cents,
      position: i.position,
    })),
  );
  redirect(`/${companyId}/vendas/${copy.id}?ok=${encodeURIComponent("Cópia criada como novo orçamento.")}`);
}
