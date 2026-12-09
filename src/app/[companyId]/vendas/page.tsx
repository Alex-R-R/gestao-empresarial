import Link from "next/link";
import { Badge, EmptyState, Flash, Money, PageHeader, Tabs, TableWrap, type SearchParams } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { SALE_STATUS_LABEL, SALE_STATUS_TONE } from "@/lib/sales/sales";
import { getCompanyContext } from "@/lib/session";
import type { Sale, SaleStatus } from "@/lib/types";

export const metadata = { title: "Vendas e orçamentos" };

const FILTERS: Record<string, SaleStatus | null> = { todos: null, orcamentos: "quote", pedidos: "order", concluidos: "done", cancelados: "cancelled" };

export default async function VendasPage({ params, searchParams }: PageProps<"/[companyId]/vendas"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  const key = typeof sp.status === "string" && sp.status in FILTERS ? sp.status : "todos";
  const base = `/${companyId}/vendas`;
  let query = ctx.supabase.from("sales").select("*, contact:contacts(name)").eq("company_id", companyId).order("number", { ascending: false }).limit(300);
  if (FILTERS[key]) query = query.eq("status", FILTERS[key]);
  const { data } = await query;
  const sales = (data ?? []) as (Sale & { contact: { name: string } | null })[];
  const canWrite = ctx.can("sales:write");

  return (
    <>
      <PageHeader title={ctx.role === "client" ? "Meus pedidos" : "Vendas e orçamentos"} actions={canWrite && <Link href={`${base}/nova`} className="btn-primary">Novo orçamento</Link>} />
      <Flash sp={sp} />
      <Tabs
        current={key}
        items={[
          { key: "todos", label: "Todos", href: base },
          { key: "orcamentos", label: "Orçamentos", href: `${base}?status=orcamentos` },
          { key: "pedidos", label: "Pedidos aprovados", href: `${base}?status=pedidos` },
          { key: "concluidos", label: "Concluídos", href: `${base}?status=concluidos` },
          { key: "cancelados", label: "Cancelados", href: `${base}?status=cancelados` },
        ]}
      />
      {sales.length === 0 ? (
        <EmptyState title="Nenhuma venda neste filtro." action={canWrite && <Link href={`${base}/nova`} className="btn-primary">Criar orçamento</Link>}>
          {canWrite && "Monte um orçamento com seus produtos e serviços. Quando o cliente aprovar, as parcelas vão para contas a receber."}
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th className="w-16">Nº</th><th>Cliente</th><th className="hidden sm:table-cell">Data</th><th className="r">Total</th><th>Situação</th></tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="num"><Link href={`${base}/${s.id}`} className="font-semibold text-acai-600 hover:underline">{s.number}</Link></td>
                  <td><Link href={`${base}/${s.id}`} className="hover:underline">{s.contact?.name}</Link></td>
                  <td className="num hidden sm:table-cell">{formatDate(s.issue_date)}</td>
                  <td className="r"><Money cents={s.total_cents} /></td>
                  <td><Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS_LABEL[s.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
