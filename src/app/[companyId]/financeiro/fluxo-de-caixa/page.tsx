import { notFound } from "next/navigation";
import { BalanceChart } from "@/components/balance-chart";
import { Money, PageHeader, Tabs, TableWrap, type SearchParams } from "@/components/ui";
import { addMonthsISO, formatDate, todayISO } from "@/lib/dates";
import { cashflow } from "@/lib/finance/cashflow";
import { loadCashflowData } from "@/lib/finance/load";
import { getCompanyContext } from "@/lib/session";
import { MonthNav, monthLabel } from "../_shared";

export const metadata = { title: "Fluxo de caixa" };

export default async function FluxoPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/fluxo-de-caixa"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  const today = todayISO();
  const view = sp.ver === "diario" ? "diario" : "mensal";
  const month = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const base = `/${companyId}/financeiro/fluxo-de-caixa`;

  const { opening, entries } = await loadCashflowData(ctx);
  const firstMonth = addMonthsISO(today.slice(0, 7) + "-01", -5);
  const range =
    view === "mensal"
      ? { from: firstMonth, to: addMonthsISO(firstMonth, 12).slice(0, 8) + "01" }
      : { from: `${month}-01`, to: addMonthsISO(`${month}-01`, 1) };
  // "to" exclusivo → último dia do período
  const to = new Date(Date.parse(range.to + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  const rows = cashflow(opening, entries, { from: range.from, to, today, granularity: view === "mensal" ? "month" : "day" });
  const label = (p: string) => (view === "mensal" ? monthLabel(p) : formatDate(p));
  const shown = view === "diario" ? rows.filter((r) => r.inCents || r.outCents || r.period === today) : rows;

  return (
    <>
      <PageHeader
        title="Fluxo de caixa"
        description="Realizado até hoje e previsto a partir de hoje, com base nos vencimentos em aberto."
        actions={view === "diario" ? <MonthNav month={month} hrefFor={(m) => `${base}?ver=diario&mes=${m}`} /> : undefined}
      />
      <Tabs
        current={view}
        items={[
          { key: "mensal", label: "Mês a mês", href: `${base}?ver=mensal` },
          { key: "diario", label: "Dia a dia", href: `${base}?ver=diario&mes=${month}` },
        ]}
      />
      <BalanceChart rows={rows} label={label} />
      <div className="mt-6">
        <TableWrap>
          <table className="table">
            <thead><tr><th>{view === "mensal" ? "Mês" : "Dia"}</th><th className="r">Entradas</th><th className="r">Saídas</th><th className="r">Resultado</th><th className="r">Saldo</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.period} className={r.projected ? "bg-paper/60" : ""}>
                  <td className="whitespace-nowrap capitalize">
                    {label(r.period)} {r.projected && <span className="text-xs text-muted">previsto</span>}
                  </td>
                  <td className="r text-entrada"><Money cents={r.inCents} /></td>
                  <td className="r text-saida"><Money cents={r.outCents} /></td>
                  <td className="r"><Money cents={r.inCents - r.outCents} signed /></td>
                  <td className="r font-semibold"><Money cents={r.balanceCents} signed /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </div>
    </>
  );
}
