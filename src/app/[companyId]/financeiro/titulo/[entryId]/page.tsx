import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Flash, Money, PageHeader, type SearchParams } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { entryStatus, openCents, STATUS_LABEL, STATUS_TONE } from "@/lib/finance/status";
import { centsInput } from "@/lib/forms";
import { getCompanyContext } from "@/lib/session";
import type { FinancialEntry } from "@/lib/types";
import { deleteEntry, payEntry, unpayEntry, updateEntry } from "../../actions";
import { AccountSelect, CategorySelect, ContactSelect, loadLookups } from "../../_shared";

export const metadata = { title: "Lançamento" };

export default async function TituloPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/titulo/[entryId]"> & { searchParams: SearchParams }) {
  const { companyId, entryId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  const { data } = await ctx.supabase.from("financial_entries").select("*, sale:sales(id, number)").eq("id", entryId).eq("company_id", companyId).maybeSingle();
  if (!data) notFound();
  const e = data as FinancialEntry & { sale: { id: string; number: number } | null };
  const { contacts, categories, accounts } = await loadLookups(ctx);
  const st = entryStatus(e, todayISO());
  const canWrite = ctx.can("finance:write");
  const isRec = e.kind === "receivable";
  const back = `/${companyId}/financeiro/${isRec ? "receber" : "pagar"}`;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={back} className="text-acai-600 underline-offset-2 hover:underline">‹ {isRec ? "Contas a receber" : "Contas a pagar"}</Link></p>
      <PageHeader title={e.description} actions={<Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>} />
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <form action={updateEntry.bind(null, companyId, entryId)} className="panel grid gap-4 p-5 sm:grid-cols-2">
          <fieldset disabled={!canWrite} className="contents">
            <label className="field sm:col-span-2"><span>Descrição</span><input className="input" name="description" defaultValue={e.description} required /></label>
            <ContactSelect contacts={contacts} defaultValue={e.contact_id} label={isRec ? "Cliente" : "Fornecedor"} />
            <label className="field"><span>Categoria</span><CategorySelect categories={categories} kind={isRec ? "income" : "expense"} defaultValue={e.category_id} /></label>
            <label className="field"><span>Valor (R$)</span><input className="input num" name="amount" defaultValue={centsInput(e.amount_cents)} required /></label>
            <label className="field"><span>Vencimento</span><input className="input" type="date" name="due_date" defaultValue={e.due_date} required /></label>
            <label className="field"><span>Competência</span><input className="input" type="date" name="competence_date" defaultValue={e.competence_date} required /></label>
            <div className="field"><span>Parcela</span><p className="py-2">{e.installment} de {e.installments}</p></div>
            <label className="field sm:col-span-2"><span>Observações</span><textarea className="input" name="notes" rows={2} defaultValue={e.notes ?? ""} /></label>
            {e.sale && <p className="text-sm sm:col-span-2">Gerado pela <Link className="text-acai-600 underline" href={`/${companyId}/vendas/${e.sale.id}`}>venda nº {e.sale.number}</Link>.</p>}
            {canWrite && <div className="sm:col-span-2"><button className="btn-primary">Salvar alterações</button></div>}
          </fieldset>
        </form>

        <section className="panel flex flex-col gap-4 p-5">
          <h2 className="text-lg font-bold text-rio-950">{isRec ? "Recebimento" : "Pagamento"}</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted">Valor</dt><dd className="text-right"><Money cents={e.amount_cents} /></dd>
            <dt className="text-muted">{isRec ? "Recebido" : "Pago"}</dt><dd className="text-right"><Money cents={e.paid_cents} /></dd>
            <dt className="text-muted">Em aberto</dt><dd className="text-right font-semibold"><Money cents={openCents(e)} /></dd>
            {e.paid_at && <><dt className="text-muted">Última baixa</dt><dd className="num text-right">{formatDate(e.paid_at)}</dd></>}
          </dl>
          {canWrite && openCents(e) > 0 && (
            <form action={payEntry.bind(null, companyId, entryId)} className="flex flex-col gap-3 border-t border-line pt-4">
              <label className="field"><span>Valor</span><input className="input num" name="paid_amount" defaultValue={centsInput(openCents(e))} /></label>
              <label className="field"><span>Data</span><input className="input" type="date" name="paid_at" defaultValue={todayISO()} /></label>
              <label className="field"><span>Conta</span><AccountSelect accounts={accounts} defaultValue={e.bank_account_id} required /></label>
              <button className="btn-primary">{isRec ? "Registrar recebimento" : "Registrar pagamento"}</button>
            </form>
          )}
          {canWrite && e.paid_cents > 0 && (
            <form action={unpayEntry.bind(null, companyId, entryId)}>
              <button className="btn-ghost">Estornar {isRec ? "recebimento" : "pagamento"}</button>
            </form>
          )}
          {canWrite && (
            <form action={deleteEntry.bind(null, companyId, entryId, e.kind)} className="mt-auto border-t border-line pt-4">
              <button className="btn-danger">Excluir lançamento</button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
