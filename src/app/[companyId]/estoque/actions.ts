"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { onlyDigits } from "@/lib/br-documents";
import { todayISO } from "@/lib/dates";
import { bool, cents, decimal, optStr, str } from "@/lib/forms";
import { done, fail, requirePermission } from "@/lib/session";
import { validateProduct } from "@/lib/stock/stock";

export async function saveProduct(companyId: string, productId: string | null, formData: FormData) {
  const back = `/${companyId}/estoque/produtos/${productId ?? "novo"}`;
  const { supabase, can } = await requirePermission(companyId, "stock:write", back);
  const kind: "product" | "service" = str(formData, "kind") === "service" ? "service" : "product";
  const row = {
    company_id: companyId,
    kind,
    sku: optStr(formData, "sku"),
    name: str(formData, "name"),
    unit: (str(formData, "unit") || "UN").toUpperCase(),
    price_cents: cents(formData, "price") ?? 0,
    cost_cents: cents(formData, "cost") ?? 0,
    ncm: kind === "product" ? onlyDigits(str(formData, "ncm")) || null : null,
    cfop: kind === "product" ? onlyDigits(str(formData, "cfop")) || null : null,
    cest: kind === "product" ? onlyDigits(str(formData, "cest")) || null : null,
    origin: kind === "product" ? str(formData, "origin") || "0" : null,
    service_code: kind === "service" ? optStr(formData, "service_code") : null,
    track_stock: kind === "product" && bool(formData, "track_stock"),
    min_stock: decimal(formData, "min_stock") ?? 0,
    archived: bool(formData, "archived"),
  };
  const errors = validateProduct(row);
  if (errors.length) fail(back, errors.join(" "));
  const res = productId
    ? await supabase.from("products").update(row).eq("id", productId).select("id").single()
    : await supabase.from("products").insert(row).select("id").single();
  if (res.error) fail(back, res.error.code === "23505" ? "Já existe um item com esse código (SKU)." : "Não foi possível salvar: " + res.error.message);
  const initial = decimal(formData, "initial_stock");
  if (!productId && initial && row.track_stock && can("stock:move")) {
    await supabase.from("stock_movements").insert({
      company_id: companyId, product_id: res.data.id, quantity: initial, reason: "initial", unit_cost_cents: row.cost_cents,
    });
  }
  revalidatePath(`/${companyId}/estoque`, "layout");
  if (!productId) redirect(`/${companyId}/estoque/produtos?ok=${encodeURIComponent("Item cadastrado.")}`);
  done(back, "Item salvo.");
}

export async function addMovement(companyId: string, formData: FormData) {
  const productId = str(formData, "product_id");
  const back = str(formData, "back") || `/${companyId}/estoque/movimentacoes`;
  const { supabase } = await requirePermission(companyId, "stock:move", back);
  const qty = decimal(formData, "quantity");
  const direction = str(formData, "direction") === "out" ? -1 : 1;
  const reason = ["purchase", "adjustment", "return"].includes(str(formData, "reason")) ? str(formData, "reason") : "adjustment";
  if (!productId) fail(back, "Escolha o produto.");
  if (!qty || qty <= 0) fail(back, "Informe uma quantidade maior que zero.");
  const { error } = await supabase.from("stock_movements").insert({
    company_id: companyId,
    product_id: productId,
    quantity: direction * qty,
    reason,
    unit_cost_cents: cents(formData, "unit_cost"),
    notes: optStr(formData, "notes"),
    occurred_at: str(formData, "occurred_at") || todayISO(),
  });
  if (error) fail(back, "Não foi possível registrar: " + error.message);
  revalidatePath(`/${companyId}/estoque`, "layout");
  done(back, "Movimentação registrada.");
}
