import { notFound } from "next/navigation";
import { Flash, PageHeader, type SearchParams } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { createEntries } from "../actions";
import { AccountSelect, CategorySelect, ContactSelect, loadLookups } from "../_shared";

export const metadata = { title: "Novo lançamento" };

export default async function NovoPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/novo"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:write")) notFound();
  const kind = sp.tipo === "pagar" ? "payable" : "receivable";
  const { contacts, categories, accounts } = await loadLookups(ctx);
  const today = todayISO();
  const people = contacts.filter((c) => c.kind === "both" || c.kind === (kind === "receivable" ? "customer" : "supplier"));

  return (
    <>
      <PageHeader title={kind === "receivable" ? "Nova receita" : "Nova despesa"} />
      <Flash sp={sp} />
      <form action={createEntries.bind(null, companyId)} className="panel grid max-w-3xl gap-4 p-5 sm:grid-cols-2">
        <input type="hidden" name="kind" value={kind} />
        <label className="field sm:col-span-2"><span>Descrição</span><input className="input" name="description" required /></label>
        <ContactSelect contacts={people} label={kind === "receivable" ? "Cliente" : "Fornecedor"} />
        <label className="field"><span>Categoria</span><CategorySelect categories={categories} kind={kind === "receivable" ? "income" : "expense"} /></label>
        <label className="field"><span>Valor total (R$)</span><input className="input num" name="amount" inputMode="decimal" placeholder="0,00" required /></label>
        <label className="field"><span>Parcelas</span><input className="input num" name="installments" type="number" min={1} max={120} defaultValue={1} /></label>
        <label className="field"><span>Vencimento (1ª parcela)</span><input className="input" name="due_date" type="date" defaultValue={today} required /></label>
        <label className="field"><span>Competência</span><input className="input" name="competence_date" type="date" defaultValue={today} /></label>
        <label className="field"><span>Conta bancária</span><AccountSelect accounts={accounts} /></label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="paid" className="size-4 accent-acai-600" />
          {kind === "receivable" ? "Já recebido (1ª parcela)" : "Já pago (1ª parcela)"}
        </label>
        <label className="field sm:col-span-2"><span>Observações</span><textarea className="input" name="notes" rows={2} /></label>
        <p className="text-xs text-muted sm:col-span-2">A competência define em que mês o valor entra no DRE; o vencimento define o fluxo de caixa.</p>
        <div className="sm:col-span-2"><button className="btn-primary">Salvar lançamento</button></div>
      </form>
    </>
  );
}
