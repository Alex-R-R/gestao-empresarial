"use client";

import { useMemo, useState } from "react";
import { formatBRL, parseBRL } from "@/lib/money";
import { saleTotals } from "@/lib/sales/sales";

type ProductOpt = { id: string; name: string; price_cents: number; unit: string };
type ContactOpt = { id: string; name: string };
type Row = { key: number; product_id: string; description: string; quantity: string; price: string; discount: string };

export type EditorInitial = {
  contact_id: string;
  issue_date: string;
  valid_until: string;
  discount: string;
  payment_terms: string;
  notes: string;
  items: { product_id: string | null; description: string; quantity: number; unit_price_cents: number; discount_cents: number }[];
};

const toInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const safeCents = (s: string) => {
  try {
    return s.trim() ? parseBRL(s) : 0;
  } catch {
    return 0;
  }
};
const qty = (s: string) => Number(s.replace(",", ".")) || 0;

export function SaleEditor({
  action,
  products,
  contacts,
  initial,
  newContactHref,
  submitLabel,
}: {
  action: (f: FormData) => Promise<void>;
  products: ProductOpt[];
  contacts: ContactOpt[];
  initial: EditorInitial;
  newContactHref: string;
  submitLabel: string;
}) {
  let seq = 0;
  const [rows, setRows] = useState<Row[]>(() =>
    (initial.items.length ? initial.items : [{ product_id: null, description: "", quantity: 1, unit_price_cents: 0, discount_cents: 0 }]).map((i) => ({
      key: seq++,
      product_id: i.product_id ?? "",
      description: i.description,
      quantity: String(i.quantity).replace(".", ","),
      price: toInput(i.unit_price_cents),
      discount: i.discount_cents ? toInput(i.discount_cents) : "",
    })),
  );
  const [discount, setDiscount] = useState(initial.discount);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const parsed = rows.map((r) => ({ quantity: qty(r.quantity), unitPriceCents: safeCents(r.price), discountCents: safeCents(r.discount) }));
  const totals = saleTotals(parsed, safeCents(discount));
  const payload = JSON.stringify(
    rows.map((r, i) => ({
      product_id: r.product_id || null,
      description: r.description,
      quantity: parsed[i].quantity,
      unit_price_cents: parsed[i].unitPriceCents,
      discount_cents: parsed[i].discountCents,
    })),
  );

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const pickProduct = (key: number, id: string) => {
    const p = byId.get(id);
    update(key, p ? { product_id: id, description: p.name, price: toInput(p.price_cents) } : { product_id: "" });
  };

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="items" value={payload} />
      <fieldset className="panel grid gap-4 p-5 sm:grid-cols-4">
        <label className="field sm:col-span-2">
          <span>Cliente</span>
          <select className="input" name="contact_id" defaultValue={initial.contact_id} required>
            <option value="" disabled>Selecione</option>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <a href={newContactHref} className="text-xs text-acai-600 underline">Cadastrar novo cliente</a>
        </label>
        <label className="field"><span>Data</span><input className="input" type="date" name="issue_date" defaultValue={initial.issue_date} /></label>
        <label className="field"><span>Válido até</span><input className="input" type="date" name="valid_until" defaultValue={initial.valid_until} /></label>
      </fieldset>

      <section className="panel overflow-x-auto">
        <table className="table min-w-[720px]">
          <thead>
            <tr><th className="w-[38%]">Item</th><th className="w-24">Qtd.</th><th className="w-32">Preço unit.</th><th className="w-28">Desconto</th><th className="r w-32">Total</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td>
                  <select className="input mb-1" value={r.product_id} onChange={(e) => pickProduct(r.key, e.target.value)} aria-label="Produto ou serviço">
                    <option value="">Item avulso</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <input className="input" value={r.description} onChange={(e) => update(r.key, { description: e.target.value })} placeholder="Descrição" aria-label="Descrição" />
                </td>
                <td><input className="input num" inputMode="decimal" value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value })} aria-label="Quantidade" /></td>
                <td><input className="input num" inputMode="decimal" value={r.price} onChange={(e) => update(r.key, { price: e.target.value })} aria-label="Preço unitário" /></td>
                <td><input className="input num" inputMode="decimal" value={r.discount} onChange={(e) => update(r.key, { discount: e.target.value })} placeholder="0,00" aria-label="Desconto do item" /></td>
                <td className="r">{formatBRL(totals.itemsTotal[i])}</td>
                <td>
                  {rows.length > 1 && (
                    <button type="button" className="btn-danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Remover item">×</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap items-start justify-between gap-4 p-4">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setRows((rs) => [...rs, { key: Date.now(), product_id: "", description: "", quantity: "1", price: "0,00", discount: "" }])}
          >
            Adicionar item
          </button>
          <dl className="grid min-w-64 grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted">Subtotal</dt><dd className="num text-right">{formatBRL(totals.subtotal)}</dd>
            <dt className="self-center text-muted"><label htmlFor="discount">Desconto geral</label></dt>
            <dd><input id="discount" className="input num text-right" name="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0,00" /></dd>
            <dt className="font-semibold">Total</dt><dd className="num text-right text-lg font-bold">{formatBRL(totals.total)}</dd>
          </dl>
        </div>
      </section>

      <fieldset className="panel grid gap-4 p-5 sm:grid-cols-2">
        <label className="field"><span>Condições de pagamento</span><input className="input" name="payment_terms" defaultValue={initial.payment_terms} placeholder="Ex.: 50% na aprovação e 50% na entrega" /></label>
        <label className="field"><span>Observações para o cliente</span><textarea className="input" name="notes" rows={2} defaultValue={initial.notes} /></label>
      </fieldset>
      <div><button className="btn-primary">{submitLabel}</button></div>
    </form>
  );
}
