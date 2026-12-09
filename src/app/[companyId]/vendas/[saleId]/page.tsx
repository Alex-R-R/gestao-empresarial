import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Flash, Money, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { entryStatus, STATUS_LABEL, STATUS_TONE } from "@/lib/finance/status";
import { SALE_STATUS_LABEL, SALE_STATUS_TONE } from "@/lib/sales/sales";
import { getCompanyContext } from "@/lib/session";
import type { FinancialEntry, Sale, SaleItem } from "@/lib/types";
import { approveSale, cancelSale, completeSale, duplicateSale, saveSale } from "../actions";
import { SaleEditor } from "../sale-editor";
import { loadEditorData } from "../_data";

export const metadata = { title: "Venda" };

export default async function VendaPage({ params, searchParams }: PageProps<"/[companyId]/vendas/[saleId]"> & { searchParams: SearchParams }) {
  const { companyId, saleId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  const { data } = await ctx.supabase
    .from("sales")
    .select("*, contact:contacts(id, name), items:sale_items(*), entries:financial_entries(*)")
    .eq("company_id", companyId)
    .eq("id", saleId)
    .maybeSingle();
  if (!data) notFound();
  const s = data as Sale & { contact: { id: string; name: string }; items: SaleItem[]; entries: FinancialEntry[] };
  const items = [...s.items].sort((a, b) => a.position - b.position);
  const entries = [...s.entries].sort((a, b) => a.installment - b.installment);
  const canWrite = ctx.can("sales:write");
  const editable = canWrite && s.status === "quote";
  const today = todayISO();
  const subtotal = items.reduce((t, i) => t + Number(i.total_cents), 0);

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/${companyId}/vendas`} className="text-acai-700 hover:underline">‹ {ctx.role === "client" ? "Meus pedidos" : "Vendas e orçamentos"}</Link></p>
      <PageHeader
        title={`${s.status === "quote" ? "Orçamento" : "Venda"} nº ${s.number}`}
        description={`${s.contact.name} · ${formatDate(s.issue_date)}`}
        actions={
          <>
            <Badge tone={SALE_STATUS_TONE[s.status]}>{SALE_STATUS_LABEL[s.status]}</Badge>
            <Link href={`/${companyId}/vendas/${saleId}/imprimir`} className="btn-secondary" target="_blank">Imprimir / PDF</Link>
            {canWrite && s.status !== "quote" && s.status !== "cancelled" && (
              <Link href={`/${companyId}/vendas/${saleId}/nota`} className="btn-secondary">Nota fiscal</Link>
            )}
            {canWrite && <form action={duplicateSale.bind(null, companyId, saleId)}><button className="btn-ghost">Duplicar</button></form>}
          </>
        }
      />
      <Flash sp={sp} />

      {editable ? (
        <SaleEditorSection companyId={companyId} sale={s} items={items} ctx={ctx} />
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Item</th><th className="r">Qtd.</th><th className="r">Preço unit.</th><th className="r">Desconto</th><th className="r">Total</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>{i.description}</td>
                  <td className="r">{Number(i.quantity).toLocaleString("pt-BR")}</td>
                  <td className="r"><Money cents={i.unit_price_cents} /></td>
                  <td className="r">{i.discount_cents ? <Money cents={i.discount_cents} /> : "—"}</td>
                  <td className="r"><Money cents={i.total_cents} /></td>
                </tr>
              ))}
              {s.discount_cents > 0 && (
                <tr><td colSpan={4} className="text-right text-muted">Subtotal <Money cents={subtotal} /> · desconto geral</td><td className="r">-<Money cents={s.discount_cents} /></td></tr>
              )}
              <tr><td colSpan={4} className="text-right font-semibold">Total</td><td className="r text-lg font-bold"><Money cents={s.total_cents} /></td></tr>
            </tbody>
          </table>
        </TableWrap>
      )}

      {canWrite && s.status === "quote" && (
        <section className="panel mt-6 p-5">
          <h2 className="mb-1 text-lg font-bold text-rio-950">Aprovar orçamento</h2>
          <p className="mb-4 text-sm text-muted">Cria as parcelas em contas a receber e dá baixa no estoque dos produtos.</p>
          <form action={approveSale.bind(null, companyId, saleId)} className="flex flex-wrap items-end gap-4">
            <label className="field"><span>Parcelas</span><input className="input num w-24" type="number" name="installments" min={1} max={120} defaultValue={1} /></label>
            <label className="field"><span>1º vencimento</span><input className="input" type="date" name="first_due" defaultValue={today} /></label>
            <button className="btn-primary">Aprovar e gerar cobranças</button>
          </form>
        </section>
      )}

      {entries.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-rio-950">Parcelas</h2>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Parcela</th><th>Vencimento</th><th className="r">Valor</th><th>Situação</th></tr></thead>
              <tbody>
                {entries.map((e) => {
                  const st = entryStatus(e, today);
                  return (
                    <tr key={e.id}>
                      <td>{ctx.can("finance:read") ? <Link className="hover:underline" href={`/${companyId}/financeiro/titulo/${e.id}`}>{e.installment}/{e.installments}</Link> : `${e.installment}/${e.installments}`}</td>
                      <td className="num">{formatDate(e.due_date)}</td>
                      <td className="r"><Money cents={e.amount_cents} /></td>
                      <td><Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}

      {canWrite && (s.status === "quote" || s.status === "order") && (
        <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-5">
          {s.status === "order" && <form action={completeSale.bind(null, companyId, saleId)}><button className="btn-secondary">Marcar como concluída</button></form>}
          <form action={cancelSale.bind(null, companyId, saleId)}><button className="btn-danger">Cancelar {s.status === "quote" ? "orçamento" : "venda"}</button></form>
        </div>
      )}
    </>
  );
}

async function SaleEditorSection({ companyId, sale, items, ctx }: { companyId: string; sale: Sale; items: SaleItem[]; ctx: Awaited<ReturnType<typeof getCompanyContext>> }) {
  const { products, contacts } = await loadEditorData(ctx);
  return (
    <SaleEditor
      action={saveSale.bind(null, companyId, sale.id)}
      products={products}
      contacts={contacts}
      newContactHref={`/${companyId}/contatos/novo?next=${encodeURIComponent(`/${companyId}/vendas/${sale.id}`)}`}
      submitLabel="Salvar orçamento"
      initial={{
        contact_id: sale.contact_id,
        issue_date: sale.issue_date,
        valid_until: sale.valid_until ?? "",
        discount: sale.discount_cents ? (sale.discount_cents / 100).toFixed(2).replace(".", ",") : "",
        payment_terms: sale.payment_terms ?? "",
        notes: sale.notes ?? "",
        items: items.map((i) => ({ product_id: i.product_id, description: i.description, quantity: Number(i.quantity), unit_price_cents: Number(i.unit_price_cents), discount_cents: Number(i.discount_cents) })),
      }}
    />
  );
}
