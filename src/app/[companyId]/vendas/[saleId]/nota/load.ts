import { buildInvoiceDrafts, isServiceItem, type FiscalItem } from "@/lib/fiscal/fiscal";
import type { CompanyContext } from "@/lib/session";
import type { Contact, Sale } from "@/lib/types";

export async function loadDrafts(ctx: CompanyContext, saleId: string) {
  const { data } = await ctx.supabase
    .from("sales")
    .select("*, contact:contacts(*), items:sale_items(*, product:products(*))")
    .eq("company_id", ctx.company.id)
    .eq("id", saleId)
    .maybeSingle();
  if (!data) return null;
  const sale = data as Sale & { contact: Contact; items: FiscalItem[] };
  const items = [...sale.items].sort((a, b) => a.position - b.position);
  const drafts = buildInvoiceDrafts(ctx.company, sale.contact, sale, items);
  const skipped = {
    nfse: !ctx.company.emits_nfse && items.some(isServiceItem),
    nfe: !ctx.company.emits_nfe && items.some((i) => !isServiceItem(i)),
  };
  return { sale, items, drafts, skipped };
}
