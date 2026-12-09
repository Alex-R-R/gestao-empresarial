import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { MOVEMENT_LABEL, stockBalance } from "@/lib/stock/stock";
import type { Product } from "@/lib/types";
import { addMovement, saveProduct } from "../../actions";
import { ProductForm } from "../../product-form";

export const metadata = { title: "Item" };

export default async function ProdutoPage({ params, searchParams }: PageProps<"/[companyId]/estoque/produtos/[productId]"> & { searchParams: SearchParams }) {
  const { companyId, productId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("stock:read")) notFound();
  const canWrite = ctx.can("stock:write");
  const back = `/${companyId}/estoque/produtos`;

  if (productId === "novo") {
    if (!canWrite) notFound();
    return (
      <>
        <p className="mb-2 text-sm"><Link href={back} className="text-acai-600 hover:underline">‹ Produtos e serviços</Link></p>
        <PageHeader title="Novo item" />
        <Flash sp={sp} />
        <ProductForm action={saveProduct.bind(null, companyId, null)} canWrite />
      </>
    );
  }

  const [{ data }, { data: moves }] = await Promise.all([
    ctx.supabase.from("products").select("*").eq("company_id", companyId).eq("id", productId).maybeSingle(),
    ctx.supabase.from("stock_movements").select("*, sale:sales(id, number)").eq("company_id", companyId).eq("product_id", productId).order("occurred_at", { ascending: false }).order("created_at", { ascending: false }).limit(200),
  ]);
  if (!data) notFound();
  const p = data as Product;
  const qty = stockBalance(moves ?? []).get(p.id) ?? 0;
  const self = `${back}/${p.id}`;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={back} className="text-acai-600 hover:underline">‹ Produtos e serviços</Link></p>
      <PageHeader title={p.name} description={p.track_stock ? `Em estoque: ${qty.toLocaleString("pt-BR")} ${p.unit}` : undefined} />
      <Flash sp={sp} />
      <ProductForm action={saveProduct.bind(null, companyId, p.id)} product={p} canWrite={canWrite} />
      {p.track_stock && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-rio-950">Movimentações</h2>
          {ctx.can("stock:move") && (
            <form action={addMovement.bind(null, companyId)} className="panel mb-4 grid gap-3 p-4 sm:grid-cols-6 sm:items-end">
              <input type="hidden" name="product_id" value={p.id} />
              <input type="hidden" name="back" value={self} />
              <label className="field"><span>Tipo</span>
                <select className="input" name="direction"><option value="in">Entrada</option><option value="out">Saída</option></select>
              </label>
              <label className="field"><span>Motivo</span>
                <select className="input" name="reason"><option value="purchase">Compra</option><option value="adjustment">Ajuste</option><option value="return">Devolução</option></select>
              </label>
              <label className="field"><span>Quantidade</span><input className="input num" name="quantity" required /></label>
              <label className="field"><span>Data</span><input className="input" type="date" name="occurred_at" defaultValue={todayISO()} /></label>
              <label className="field"><span>Observação</span><input className="input" name="notes" /></label>
              <button className="btn-secondary">Registrar</button>
            </form>
          )}
          <TableWrap>
            <table className="table">
              <thead><tr><th>Data</th><th>Motivo</th><th className="r">Quantidade</th><th>Observação</th></tr></thead>
              <tbody>
                {(moves ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="num">{formatDate(m.occurred_at)}</td>
                    <td>{MOVEMENT_LABEL[m.reason]}{m.sale && <> · <Link className="text-acai-600 hover:underline" href={`/${companyId}/vendas/${m.sale.id}`}>venda {m.sale.number}</Link></>}</td>
                    <td className={`r ${Number(m.quantity) < 0 ? "text-saida" : "text-entrada"}`}>{Number(m.quantity).toLocaleString("pt-BR")}</td>
                    <td className="text-muted">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}
    </>
  );
}
