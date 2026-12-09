import type { CompanyContext } from "@/lib/session";
import type { FlowEntry } from "./cashflow";

/**
 * Saldo inicial das contas ativas e os fluxos agregados por dia (realizado na data do pagamento,
 * previsto no vencimento), calculados no banco para não depender do limite de linhas da API.
 */
export async function loadCashflowData(ctx: CompanyContext) {
  const [{ data: accounts }, { data: flows }] = await Promise.all([
    ctx.supabase.from("bank_accounts").select("initial_balance_cents").eq("company_id", ctx.company.id).eq("archived", false),
    ctx.supabase.rpc("cashflow_flows", { company: ctx.company.id }),
  ]);
  const opening = (accounts ?? []).reduce((s, a) => s + Number(a.initial_balance_cents), 0);
  const entries: FlowEntry[] = ((flows ?? []) as { flow_date: string; kind: "receivable" | "payable"; realized: boolean; cents: number }[]).map((f) => {
    const cents = Number(f.cents);
    return f.realized
      ? { kind: f.kind, amount_cents: cents, paid_cents: cents, paid_at: f.flow_date, due_date: f.flow_date }
      : { kind: f.kind, amount_cents: cents, paid_cents: 0, paid_at: null, due_date: f.flow_date };
  });
  return { opening, entries };
}
