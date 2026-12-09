import Link from "next/link";
import { notFound } from "next/navigation";
import { Money, PageHeader, type SearchParams } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { DRE_ROWS, yearlyDRE } from "@/lib/reports/load";
import { getCompanyContext } from "@/lib/session";

export const metadata = { title: "DRE" };

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export default async function DrePage({ params, searchParams }: PageProps<"/[companyId]/relatorios/dre"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("reports:read")) notFound();
  const year = Number(sp.ano) >= 2000 && Number(sp.ano) <= 2100 ? Number(sp.ano) : Number(todayISO().slice(0, 4));
  const { months, total } = await yearlyDRE(ctx, year);
  const base = `/${companyId}/relatorios/dre`;
  const margin = total.receitaLiquida ? (total.lucroLiquido / total.receitaLiquida) * 100 : null;

  return (
    <>
      <PageHeader
        title={`DRE ${year}`}
        description="Demonstração do resultado por competência: o mês em que a receita ou a despesa aconteceu, pago ou não."
        actions={
          <>
            <Link href={`${base}?ano=${year - 1}`} className="btn-secondary px-3" aria-label="Ano anterior">‹ {year - 1}</Link>
            <Link href={`${base}?ano=${year + 1}`} className="btn-secondary px-3" aria-label="Próximo ano">{year + 1} ›</Link>
            <a href={`${base}/csv?ano=${year}`} className="btn-secondary">Exportar CSV</a>
          </>
        }
      />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Receita líquida</dt><dd className="text-xl font-semibold"><Money cents={total.receitaLiquida} /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Lucro bruto</dt><dd className="text-xl font-semibold"><Money cents={total.lucroBruto} /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Lucro líquido</dt><dd className="text-xl font-semibold"><Money cents={total.lucroLiquido} signed /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-sm text-muted">Margem líquida</dt><dd className="num text-xl font-semibold">{margin == null ? "—" : `${margin.toFixed(1).replace(".", ",")}%`}</dd></div>
      </dl>
      {total.unclassified > 0 && (
        <p className="mb-4 rounded-[var(--radius-field)] bg-alerta-100 px-4 py-3 text-sm text-alerta">
          {total.unclassified} lançamento(s) sem categoria entraram como receita bruta ou despesa operacional. Classifique-os para um DRE mais preciso.
        </p>
      )}
      <div className="panel overflow-x-auto">
        <table className="table min-w-[1100px] text-[13px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-56 bg-white">Linha</th>
              {MES.map((m) => <th key={m} className="r">{m}</th>)}
              <th className="r">Total</th>
            </tr>
          </thead>
          <tbody>
            {DRE_ROWS.map((row) => (
              <DreRowView key={row.key} row={row} months={months} total={total} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function DreRowView({ row, months, total }: { row: (typeof DRE_ROWS)[number]; months: Awaited<ReturnType<typeof yearlyDRE>>["months"]; total: Awaited<ReturnType<typeof yearlyDRE>>["total"] }) {
  const v = (d: typeof total) => d[row.key] as number;
  const details = row.group ? total.lines[row.group] : [];
  return (
    <>
      <tr className={row.strong ? "bg-rio-100/50 font-semibold" : ""}>
        <td className={`sticky left-0 z-10 ${row.strong ? "bg-[#eef4f2]" : "bg-white"}`}>{row.label}</td>
        {months.map((m, i) => <td key={i} className="r">{v(m) ? <Money cents={v(m)} signed={row.strong} /> : <span className="text-muted">—</span>}</td>)}
        <td className="r font-semibold"><Money cents={v(total)} signed={row.strong} /></td>
      </tr>
      {details.length > 1 &&
        details.map((d) => (
          <tr key={d.category} className="text-muted">
            <td className="sticky left-0 z-10 bg-white pl-7">{d.category}</td>
            {months.map((m, i) => {
              const c = m.lines[row.group!].find((x) => x.category === d.category)?.cents ?? 0;
              return <td key={i} className="r">{c ? <Money cents={c} /> : ""}</td>;
            })}
            <td className="r"><Money cents={d.cents} /></td>
          </tr>
        ))}
    </>
  );
}
