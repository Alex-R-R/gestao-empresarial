import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Flash, Money, PageHeader, type SearchParams } from "@/components/ui";
import { formatDocument } from "@/lib/br-documents";
import { formatDate } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { saveDrafts } from "./actions";
import { loadDrafts } from "./load";

export const metadata = { title: "Nota fiscal" };

export default async function NotaPage({ params, searchParams }: PageProps<"/[companyId]/vendas/[saleId]/nota"> & { searchParams: SearchParams }) {
  const { companyId, saleId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (ctx.role === "client") notFound();
  const loaded = await loadDrafts(ctx, saleId);
  if (!loaded) notFound();
  const { sale, drafts, skipped } = loaded;
  const { data: saved } = await ctx.supabase.from("invoice_drafts").select("type, status, updated_at").eq("sale_id", saleId);
  const savedOf = new Map((saved ?? []).map((s) => [s.type, s]));
  const canSave = ctx.can("sales:write") || ctx.can("finance:write");

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/${companyId}/vendas/${saleId}`} className="text-acai-700 hover:underline">‹ Venda nº {sale.number}</Link></p>
      <PageHeader
        title="Dados da nota fiscal"
        description="O app confere e organiza os dados da nota. A emissão na prefeitura e na SEFAZ chega numa próxima fase."
        actions={canSave && drafts.length > 0 && <form action={saveDrafts.bind(null, companyId, saleId)}><button className="btn-primary">Salvar dados da nota</button></form>}
      />
      <Flash sp={sp} />
      {skipped.nfe && <p className="mb-4 rounded-[var(--radius-field)] bg-alerta-100 px-4 py-3 text-sm text-alerta">Esta venda tem produtos, mas a empresa não está marcada como emissora de NF-e. Ajuste em <Link className="underline" href={`/${companyId}/configuracoes/empresa`}>Dados da empresa</Link>.</p>}
      {skipped.nfse && <p className="mb-4 rounded-[var(--radius-field)] bg-alerta-100 px-4 py-3 text-sm text-alerta">Esta venda tem serviços, mas a empresa não está marcada como emissora de NFS-e. Ajuste em <Link className="underline" href={`/${companyId}/configuracoes/empresa`}>Dados da empresa</Link>.</p>}
      <div className="flex flex-col gap-6">
        {drafts.map((d) => {
          const s = savedOf.get(d.type);
          return (
            <section key={d.type} className="panel p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-rio-950">{d.type === "nfse" ? "NFS-e (serviços)" : "NF-e (produtos)"}</h2>
                <span className="flex items-center gap-2">
                  {d.errors.length === 0 ? <Badge tone="good">Dados completos</Badge> : <Badge tone="warn">{d.errors.length} pendência(s)</Badge>}
                  {s && <span className="text-xs text-muted">salvo em {formatDate(s.updated_at)}</span>}
                </span>
              </div>
              {d.errors.length > 0 && (
                <div className="mb-4 rounded-[var(--radius-field)] border border-alerta/30 bg-alerta-100 p-4 text-sm">
                  <p className="mb-2 font-semibold text-alerta">Falta para emitir:</p>
                  <ul className="list-disc pl-5 text-ink">{d.errors.map((e) => <li key={e}>{e}</li>)}</ul>
                  <p className="mt-3 text-muted">
                    Corrija em <Link className="text-acai-700 underline" href={`/${companyId}/configuracoes/empresa`}>Dados da empresa</Link>,{" "}
                    <Link className="text-acai-700 underline" href={`/${companyId}/contatos/${sale.contact_id}`}>cadastro do cliente</Link> ou{" "}
                    <Link className="text-acai-700 underline" href={`/${companyId}/estoque/produtos`}>produtos e serviços</Link>.
                  </p>
                </div>
              )}
              {d.type === "nfse" ? (
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <dt className="text-muted">Tomador</dt><dd>{d.payload.tomador.nome} {d.payload.tomador.documento && `· ${formatDocument(d.payload.tomador.documento)}`}</dd>
                  <dt className="text-muted">Código do serviço</dt><dd>{d.payload.servico.codigoServico ?? "—"}</dd>
                  <dt className="text-muted">Discriminação</dt><dd className="whitespace-pre-line">{d.payload.servico.discriminacao}</dd>
                  <dt className="text-muted">Valor dos serviços</dt><dd><Money cents={d.payload.valores.valorServicos} /></dd>
                  <dt className="text-muted">Desconto</dt><dd><Money cents={d.payload.valores.desconto} /></dd>
                  <dt className="text-muted">ISS ({d.payload.valores.aliquotaIss ?? "—"}%)</dt><dd><Money cents={d.payload.valores.valorIss} /></dd>
                </dl>
              ) : (
                <div className="overflow-x-auto">
                  <p className="mb-2 text-sm">Destinatário: {d.payload.destinatario.nome} {d.payload.destinatario.documento && `· ${formatDocument(d.payload.destinatario.documento)}`}</p>
                  <table className="table">
                    <thead><tr><th>Item</th><th>NCM</th><th>CFOP</th><th className="r">Qtd.</th><th className="r">Valor</th><th className="r">Desconto</th></tr></thead>
                    <tbody>
                      {d.payload.itens.map((i) => (
                        <tr key={i.numero}>
                          <td>{i.descricao}</td><td className="num">{i.ncm ?? "—"}</td><td className="num">{i.cfop ?? "—"}</td>
                          <td className="r">{i.quantidade.toLocaleString("pt-BR")} {i.unidade}</td>
                          <td className="r"><Money cents={i.valorBruto} /></td><td className="r"><Money cents={i.desconto} /></td>
                        </tr>
                      ))}
                      <tr><td colSpan={4} className="text-right font-semibold">Total da nota</td><td colSpan={2} className="r font-bold"><Money cents={d.payload.totais.total} /></td></tr>
                    </tbody>
                  </table>
                </div>
              )}
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-acai-700">Ver dados técnicos (JSON)</summary>
                <pre className="mt-2 max-h-80 overflow-auto rounded-[var(--radius-field)] bg-paper p-3 text-xs">{JSON.stringify(d.payload, null, 2)}</pre>
              </details>
            </section>
          );
        })}
        {drafts.length === 0 && !skipped.nfe && !skipped.nfse && <p className="text-muted">Esta venda não tem itens para nota fiscal.</p>}
      </div>
    </>
  );
}
