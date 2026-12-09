import Link from "next/link";
import { Badge, EmptyState, Flash, Money, PageHeader, Tabs, TableWrap } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { entryStatus, openCents, STATUS_LABEL, STATUS_TONE } from "@/lib/finance/status";
import type { CompanyContext } from "@/lib/session";
import type { EntryKind, FinancialEntry } from "@/lib/types";
import { MonthNav } from "./_shared";

type Filter = "todos" | "abertos" | "vencidos" | "pagos";

export async function EntriesList({
  ctx,
  kind,
  sp,
}: {
  ctx: CompanyContext;
  kind: EntryKind;
  sp: Record<string, string | string[] | undefined>;
}) {
  const today = todayISO();
  const month = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const filter = (["todos", "abertos", "vencidos", "pagos"].includes(String(sp.status)) ? sp.status : "todos") as Filter;
  const slug = kind === "receivable" ? "receber" : "pagar";
  const base = `/${ctx.company.id}/financeiro/${slug}`;
  const href = (o: { mes?: string; status?: string }) => `${base}?mes=${o.mes ?? month}&status=${o.status ?? filter}`;

  let query = ctx.supabase
    .from("financial_entries")
    .select("*, contact:contacts(name), category:categories(name)")
    .eq("company_id", ctx.company.id)
    .eq("kind", kind)
    .order("due_date")
    .order("description");
  if (filter === "vencidos") {
    query = query.lt("due_date", today);
  } else {
    const [y, m] = month.split("-").map(Number);
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    query = query.gte("due_date", `${month}-01`).lte("due_date", end);
  }
  const { data } = await query;
  type Row = FinancialEntry & { contact: { name: string } | null; category: { name: string } | null };
  let rows = (data ?? []) as Row[];
  // filtro por coluna x coluna não existe no PostgREST: aplica aqui.
  if (filter === "vencidos") rows = rows.filter((r) => r.paid_cents < r.amount_cents);
  if (filter === "abertos") rows = rows.filter((r) => r.paid_cents < r.amount_cents);
  if (filter === "pagos") rows = rows.filter((r) => r.paid_cents >= r.amount_cents);

  const totalOpen = rows.reduce((s, r) => s + openCents(r), 0);
  const totalOverdue = rows.filter((r) => entryStatus(r, today) === "overdue").reduce((s, r) => s + openCents(r), 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid_cents, 0);
  const canWrite = ctx.can("finance:write");
  const isClient = ctx.role === "client";
  const title = isClient ? "Minhas cobranças" : kind === "receivable" ? "Contas a receber" : "Contas a pagar";

  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            {filter !== "vencidos" && <MonthNav month={month} hrefFor={(mes) => href({ mes })} />}
            {canWrite && (
              <Link href={`/${ctx.company.id}/financeiro/novo?tipo=${slug}`} className="btn-primary">
                {kind === "receivable" ? "Nova receita" : "Nova despesa"}
              </Link>
            )}
          </>
        }
      />
      <Flash sp={sp} />
      <Tabs
        current={filter}
        items={[
          { key: "todos", label: "Todos", href: href({ status: "todos" }) },
          { key: "abertos", label: "Em aberto", href: href({ status: "abertos" }) },
          { key: "vencidos", label: "Vencidos (todos os meses)", href: href({ status: "vencidos" }) },
          { key: "pagos", label: kind === "receivable" ? "Recebidos" : "Pagos", href: href({ status: "pagos" }) },
        ]}
      />
      <dl className="mb-5 grid grid-cols-3 gap-3 text-sm">
        <div className="panel px-4 py-3"><dt className="text-muted">Em aberto</dt><dd className="text-lg font-semibold"><Money cents={totalOpen} /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-muted">Vencido</dt><dd className="text-lg font-semibold text-saida"><Money cents={totalOverdue} /></dd></div>
        <div className="panel px-4 py-3"><dt className="text-muted">{kind === "receivable" ? "Recebido" : "Pago"}</dt><dd className="text-lg font-semibold"><Money cents={totalPaid} /></dd></div>
      </dl>
      {rows.length === 0 ? (
        <EmptyState title="Nada por aqui neste filtro.">
          {canWrite ? "Lance uma conta ou mude o mês para ver outros lançamentos." : "Mude o mês para ver outros lançamentos."}
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>Vencimento</th>
                <th>Descrição</th>
                <th className="hidden md:table-cell">Categoria</th>
                <th className="r">Valor</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = entryStatus(r, today);
                return (
                  <tr key={r.id}>
                    <td className="num whitespace-nowrap">{formatDate(r.due_date)}</td>
                    <td>
                      {isClient ? (
                        <span className="font-medium">{r.description}</span>
                      ) : (
                        <Link href={`/${ctx.company.id}/financeiro/titulo/${r.id}`} className="font-medium text-ink underline-offset-2 hover:underline">
                          {r.description}
                        </Link>
                      )}
                      {r.contact && <span className="block text-xs text-muted">{r.contact.name}</span>}
                    </td>
                    <td className="hidden text-muted md:table-cell">{r.category?.name ?? "—"}</td>
                    <td className="r"><Money cents={r.amount_cents} /></td>
                    <td><Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
