import type { CompanyContext } from "@/lib/session";
import type { FlowEntry } from "./cashflow";

/** Saldo inicial somado das contas ativas e todos os títulos, para o fluxo de caixa. */
export async function loadCashflowData(ctx: CompanyContext) {
  const [{ data: accounts }, { data: entries }] = await Promise.all([
    ctx.supabase.from("bank_accounts").select("initial_balance_cents").eq("company_id", ctx.company.id).eq("archived", false),
    ctx.supabase
      .from("financial_entries")
      .select("kind, amount_cents, paid_cents, paid_at, due_date")
      .eq("company_id", ctx.company.id)
      .limit(20000),
  ]);
  const opening = (accounts ?? []).reduce((s, a) => s + Number(a.initial_balance_cents), 0);
  return { opening, entries: (entries ?? []) as FlowEntry[] };
}
