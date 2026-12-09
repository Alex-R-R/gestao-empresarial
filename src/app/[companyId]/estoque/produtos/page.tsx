import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, EmptyState, Flash, Money, PageHeader, Tabs, TableWrap, type SearchParams } from "@/components/ui";
import { getCompanyContext } from "@/lib/session";
import { stockBalance } from "@/lib/stock/stock";
import type { Product } from "@/lib/types";

export const metadata = { title: "Produtos e serviços" };

export default async function ProdutosPage({ params, searchParams }: PageProps<"/[companyId]/estoque/produtos"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("stock:read")) notFound();
  const tipo = sp.tipo === "servicos" ? "service" : sp.tipo === "produtos" ? "product" : null;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const base = `/${companyId}/estoque/produtos`;

  let query = ctx.supabase.from("products").select("*").eq("company_id", companyId).eq("archived", false).order("name");
  if (tipo) query = query.eq("kind", tipo);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,sku.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const [{ data }, { data: moves }] = await Promise.all([
    query,
    ctx.supabase.from("stock_movements").select("product_id, quantity").eq("company_id", companyId).limit(50000),
  ]);
  const products = (data ?? []) as Product[];
  const balance = stockBalance(moves ?? []);

  return (
    <>
      <PageHeader
        title="Produtos e serviços"
        actions={ctx.can("stock:write") && <Link href={`${base}/novo`} className="btn-primary">Novo item</Link>}
      />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs
          current={tipo === "service" ? "servicos" : tipo === "product" ? "produtos" : "todos"}
          items={[
            { key: "todos", label: "Todos", href: base },
            { key: "produtos", label: "Produtos", href: `${base}?tipo=produtos` },
            { key: "servicos", label: "Serviços", href: `${base}?tipo=servicos` },
          ]}
        />
        <form className="flex gap-2">
          {tipo && <input type="hidden" name="tipo" value={sp.tipo as string} />}
          <input className="input" name="q" defaultValue={q} placeholder="Buscar por nome ou código" aria-label="Buscar" />
        </form>
      </div>
      {products.length === 0 ? (
        <EmptyState title="Nenhum item encontrado." action={ctx.can("stock:write") && <Link href={`${base}/novo`} className="btn-primary">Cadastrar item</Link>}>
          Cadastre os produtos e serviços que você vende para usá-los nos orçamentos.
        </EmptyState>
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Item</th><th className="hidden sm:table-cell">Código</th><th className="r">Preço</th><th className="r">Estoque</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const qty = balance.get(p.id) ?? 0;
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`${base}/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                      <span className="ml-2"><Badge tone={p.kind === "service" ? "accent" : "neutral"}>{p.kind === "service" ? "Serviço" : "Produto"}</Badge></span>
                    </td>
                    <td className="hidden text-muted sm:table-cell">{p.sku ?? "—"}</td>
                    <td className="r"><Money cents={p.price_cents} /></td>
                    <td className="r">
                      {p.track_stock ? (
                        <span className={qty < 0 ? "font-semibold text-saida" : qty <= Number(p.min_stock) ? "font-semibold text-alerta" : ""}>
                          {qty.toLocaleString("pt-BR")} {p.unit}
                        </span>
                      ) : <span className="text-muted">—</span>}
                    </td>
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
