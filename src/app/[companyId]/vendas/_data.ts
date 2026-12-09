import type { CompanyContext } from "@/lib/session";

export async function loadEditorData(ctx: CompanyContext) {
  const [{ data: products }, { data: contacts }] = await Promise.all([
    ctx.supabase.from("products").select("id, name, price_cents, unit").eq("company_id", ctx.company.id).eq("archived", false).order("name"),
    ctx.supabase.from("contacts").select("id, name").eq("company_id", ctx.company.id).in("kind", ["customer", "both"]).order("name"),
  ]);
  return { products: products ?? [], contacts: contacts ?? [] };
}
