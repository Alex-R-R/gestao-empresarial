"use server";

import { done, fail, requirePermission } from "@/lib/session";
import { loadDrafts } from "./load";

export async function saveDrafts(companyId: string, saleId: string) {
  const back = `/${companyId}/vendas/${saleId}/nota`;
  const ctx = await requirePermission(companyId, "sales:read", back);
  if (!ctx.can("sales:write") && !ctx.can("finance:write")) fail(back, "Seu perfil não tem permissão para esta ação.");
  const loaded = await loadDrafts(ctx, saleId);
  if (!loaded) fail(back, "Venda não encontrada.");
  const rows = loaded.drafts.map((d) => ({
    company_id: companyId,
    sale_id: saleId,
    type: d.type,
    payload: d.payload,
    errors: d.errors,
    status: d.errors.length ? "draft" : "ready",
    updated_at: new Date().toISOString(),
  }));
  if (rows.length === 0) fail(back, "Nenhuma nota para preparar nesta venda.");
  const { error } = await ctx.supabase.from("invoice_drafts").upsert(rows, { onConflict: "sale_id,type" });
  if (error) fail(back, "Não foi possível salvar: " + error.message);
  const ready = rows.filter((r) => r.status === "ready").length;
  done(back, ready === rows.length ? "Dados salvos e prontos para emissão." : "Rascunho salvo. Corrija as pendências para deixar pronto.");
}
