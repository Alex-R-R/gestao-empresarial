import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { MOVEMENT_LABEL } from "@/lib/stock/stock";
import { addMovement } from "../actions";

export const metadata = { title: "Movimentações de estoque" };

export default async function MovimentacoesPage({ params, searchParams }: PageProps<"/[companyId]/estoque/movimentacoes"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("stock:read")) notFound();
  const [{ data: moves }, { data: products }] = await Promise.all([
    ctx.supabase.from("stock_movements").select("*, product:products(id, name, unit)").eq("company_id", companyId).order("occurred_at", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    ctx.supabase.from("products").select("id, name").eq("company_id", companyId).eq("track_stock", true).eq("archived", false).order("name"),
  ]);

  return (
    <>
      <PageHeader title="Movimentações de estoque" description="Entradas e saídas. As vendas aprovadas dão baixa automaticamente." />
      <Flash sp={sp} />
      {ctx.can("stock:write") && (products ?? []).length > 0 && (
        <form action={addMovement.bind(null, companyId)} className="panel mb-6 grid gap-3 p-4 sm:grid-cols-6 sm:items-end">
          <label className="field sm:col-span-2"><span>Produto</span>
            <select className="input" name="product_id" required defaultValue="">
              <option value="" disabled>Selecione</option>
              {(products ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Tipo</span><select className="input" name="direction"><option value="in">Entrada</option><option value="out">Saída</option></select></label>
          <label className="field"><span>Motivo</span><select className="input" name="reason"><option value="purchase">Compra</option><option value="adjustment">Ajuste</option><option value="return">Devolução</option></select></label>
          <label className="field"><span>Quantidade</span><input className="input num" name="quantity" required /></label>
          <input type="hidden" name="occurred_at" value={todayISO()} />
          <button className="btn-secondary">Registrar</button>
        </form>
      )}
      <TableWrap>
        <table className="table">
          <thead><tr><th>Data</th><th>Produto</th><th>Motivo</th><th className="r">Quantidade</th></tr></thead>
          <tbody>
            {(moves ?? []).map((m) => (
              <tr key={m.id}>
                <td className="num">{formatDate(m.occurred_at)}</td>
                <td><Link className="hover:underline" href={`/${companyId}/estoque/produtos/${m.product?.id}`}>{m.product?.name}</Link></td>
                <td>{MOVEMENT_LABEL[m.reason]}</td>
                <td className={`r ${Number(m.quantity) < 0 ? "text-saida" : "text-entrada"}`}>{Number(m.quantity).toLocaleString("pt-BR")} {m.product?.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
