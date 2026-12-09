import Link from "next/link";
import { notFound } from "next/navigation";
import { Money, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { fetchAll } from "@/lib/supabase/fetch-all";

export const metadata = { title: "Vendas por período" };

const MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export default async function RelVendasPage({ params, searchParams }: PageProps<"/[companyId]/relatorios/vendas"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("reports:read")) notFound();
  const year = Number(sp.ano) >= 2000 && Number(sp.ano) <= 2100 ? Number(sp.ano) : Number(todayISO().slice(0, 4));
  const base = `/${companyId}/relatorios/vendas`;
  const data = await fetchAll((from, to) =>
    ctx.supabase
      .from("sales")
      .select("issue_date, total_cents, contact:contacts(name), items:sale_items(description, quantity, total_cents)")
      .eq("company_id", companyId)
      .in("status", ["order", "done"])
      .gte("issue_date", `${year}-01-01`)
      .lte("issue_date", `${year}-12-31`)
      .order("number")
      .range(from, to),
  );
  const sales = data as unknown as { issue_date: string; total_cents: number; contact: { name: string } | null; items: { description: string; quantity: number; total_cents: number }[] }[];

  const byMonth = MES.map((_, i) => sales.filter((s) => Number(s.issue_date.slice(5, 7)) === i + 1));
  const total = sales.reduce((t, s) => t + Number(s.total_cents), 0);
  const tally = (pairs: [string, number][]) => {
    const m = new Map<string, number>();
    for (const [k, v] of pairs) m.set(k, (m.get(k) ?? 0) + v);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 10);
  };
  const topCustomers = tally(sales.map((s) => [s.contact?.name ?? "—", Number(s.total_cents)]));
  const topItems = tally(sales.flatMap((s) => s.items.map((i) => [i.description, Number(i.total_cents)] as [string, number])));

  return (
    <>
      <PageHeader
        title={`Vendas de ${year}`}
        description="Pedidos aprovados e concluídos, pela data da venda."
        actions={
          <>
            <Link href={`${base}?ano=${year - 1}`} className="btn-secondary px-3">‹ {year - 1}</Link>
            <Link href={`${base}?ano=${year + 1}`} className="btn-secondary px-3">{year + 1} ›</Link>
          </>
        }
      />
      <dl className="mb-6 grid grid-cols-3 gap-3">
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Total vendido</dt><dd className="text-xl font-semibold"><Money cents={total} /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Vendas</dt><dd className="num text-xl font-semibold">{sales.length}</dd></div>
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Ticket médio</dt><dd className="text-xl font-semibold"><Money cents={sales.length ? Math.round(total / sales.length) : 0} /></dd></div>
      </dl>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <TableWrap>
          <table className="table">
            <thead><tr><th>Mês</th><th className="r">Vendas</th><th className="r">Total</th></tr></thead>
            <tbody>
              {byMonth.map((list, i) => (
                <tr key={i}>
                  <td>{MES[i]}</td>
                  <td className="r">{list.length || "—"}</td>
                  <td className="r">{list.length ? <Money cents={list.reduce((t, s) => t + Number(s.total_cents), 0)} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <div className="flex flex-col gap-6">
          <Ranking title="Clientes que mais compraram" rows={topCustomers} />
          <Ranking title="Itens mais vendidos (em valor)" rows={topItems} />
        </div>
      </div>
    </>
  );
}

function Ranking({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <section className="panel p-4">
      <h2 className="mb-2 font-bold text-rio-950">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-muted">Sem vendas no período.</p> : (
        <ol className="flex flex-col gap-1 text-sm">
          {rows.map(([name, cents]) => (
            <li key={name} className="flex justify-between gap-4"><span className="truncate">{name}</span><Money cents={cents} /></li>
          ))}
        </ol>
      )}
    </section>
  );
}
