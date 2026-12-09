import { notFound } from "next/navigation";
import { formatDocument } from "@/lib/br-documents";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { getCompanyContext } from "@/lib/session";
import type { Contact, Sale, SaleItem } from "@/lib/types";
import { PrintButton } from "./print-button";

export const metadata = { title: "Imprimir" };

export default async function ImprimirPage({ params }: PageProps<"/[companyId]/vendas/[saleId]/imprimir">) {
  const { companyId, saleId } = await params;
  const { supabase, company: c } = await getCompanyContext(companyId);
  const { data } = await supabase.from("sales").select("*, contact:contacts(*), items:sale_items(*)").eq("company_id", companyId).eq("id", saleId).maybeSingle();
  if (!data) notFound();
  const s = data as Sale & { contact: Contact; items: SaleItem[] };
  const items = [...s.items].sort((a, b) => a.position - b.position);
  const subtotal = items.reduce((t, i) => t + Number(i.total_cents), 0);
  const addr = (a: Contact["address"]) => [a?.street && `${a.street}, ${a.number ?? "s/n"}`, a?.district, a?.city && `${a.city}/${a.state ?? ""}`].filter(Boolean).join(" · ");

  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-white print:static">
      <article className="mx-auto max-w-3xl p-8 text-[14px] text-ink">
        <div className="mb-6 flex justify-end print:hidden"><PrintButton /></div>
        <header className="mb-8 flex items-start justify-between gap-6 border-b-2 border-rio-900 pb-5">
          <div>
            <p className="font-display text-2xl font-bold text-rio-950">{c.legal_name || c.name}</p>
            {c.cnpj && <p className="num">CNPJ {formatDocument(c.cnpj)}</p>}
            <p className="text-muted">{addr(c.address)}</p>
            <p className="text-muted">{[c.email, c.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-xl font-bold">{s.status === "quote" ? "Orçamento" : "Pedido"} nº {s.number}</p>
            <p>Emitido em {formatDate(s.issue_date)}</p>
            {s.valid_until && s.status === "quote" && <p>Válido até {formatDate(s.valid_until)}</p>}
          </div>
        </header>
        <section className="mb-6">
          <p className="text-muted">Para</p>
          <p className="font-semibold">{s.contact.name}</p>
          {s.contact.document && <p className="num">{formatDocument(s.contact.document)}</p>}
          <p className="text-muted">{addr(s.contact.address)}</p>
        </section>
        <table className="table mb-6">
          <thead><tr><th>Descrição</th><th className="r">Qtd.</th><th className="r">Unitário</th><th className="r">Total</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.description}</td>
                <td className="r">{Number(i.quantity).toLocaleString("pt-BR")}</td>
                <td className="r">{formatBRL(i.unit_price_cents)}</td>
                <td className="r">{formatBRL(i.total_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto grid w-64 grid-cols-2 gap-1">
          {s.discount_cents > 0 && <><dt>Subtotal</dt><dd className="num text-right">{formatBRL(subtotal)}</dd><dt>Desconto</dt><dd className="num text-right">-{formatBRL(s.discount_cents)}</dd></>}
          <dt className="font-bold">Total</dt><dd className="num text-right text-lg font-bold">{formatBRL(s.total_cents)}</dd>
        </dl>
        {s.payment_terms && <p className="mt-6"><span className="font-semibold">Pagamento:</span> {s.payment_terms}</p>}
        {s.notes && <p className="mt-2 whitespace-pre-line">{s.notes}</p>}
      </article>
    </div>
  );
}
