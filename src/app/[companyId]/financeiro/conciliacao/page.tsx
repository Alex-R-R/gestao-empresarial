import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, Flash, Money, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { daysBetween, formatDate } from "@/lib/dates";
import { suggestMatches } from "@/lib/finance/reconcile";
import { openCents } from "@/lib/finance/status";
import { formatBRL } from "@/lib/money";
import { getCompanyContext } from "@/lib/session";
import type { FinancialEntry } from "@/lib/types";
import { createFromTransaction, ignoreTransaction, importOFX, reconcile, reconcileFromForm } from "../actions";
import { CategorySelect, loadLookups } from "../_shared";

export const metadata = { title: "Conciliação bancária" };

type Tx = { id: string; fitid: string; posted_at: string; amount_cents: number; memo: string | null };

export default async function ConciliacaoPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/conciliacao"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  const canWrite = ctx.can("finance:write");
  const { accounts, categories } = await loadLookups(ctx);
  const accountId = typeof sp.conta === "string" && accounts.some((a) => a.id === sp.conta) ? sp.conta : accounts[0]?.id;
  const base = `/${companyId}/financeiro/conciliacao`;

  const [{ data: txData }, { data: openData }] = accountId
    ? await Promise.all([
        ctx.supabase.from("bank_transactions").select("id, fitid, posted_at, amount_cents, memo")
          .eq("company_id", companyId).eq("bank_account_id", accountId).is("entry_id", null).eq("ignored", false)
          .order("posted_at").limit(300),
        ctx.supabase.from("financial_entries").select("id, kind, description, amount_cents, paid_cents, due_date, contact:contacts(name)")
          .eq("company_id", companyId).gt("open_cents", 0).order("due_date", { ascending: false }).limit(1000),
      ])
    : [{ data: [] }, { data: [] }];
  const txs = (txData ?? []) as Tx[];
  const open = ((openData ?? []) as unknown as (FinancialEntry & { contact: { name: string } | null })[]).filter((e) => openCents(e) > 0);
  const suggestions = suggestMatches(txs.map((t) => ({ fitid: t.fitid, postedAt: t.posted_at, amountCents: t.amount_cents })), open);
  const byId = new Map(open.map((e) => [e.id, e]));

  return (
    <>
      <PageHeader title="Conciliação bancária" description="Importe o extrato OFX do banco e confirme qual lançamento cada movimentação quita." />
      <Flash sp={sp} />
      {accounts.length > 1 && (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Contas">
          {accounts.map((a) => (
            <Link key={a.id} href={`${base}?conta=${a.id}`} aria-current={a.id === accountId ? "page" : undefined}
              className={a.id === accountId ? "btn-primary" : "btn-secondary"}>{a.name}</Link>
          ))}
        </nav>
      )}
      {canWrite && accountId && (
        <form action={importOFX.bind(null, companyId)} className="panel mb-6 flex flex-wrap items-end gap-4 p-5">
          <input type="hidden" name="bank_account_id" value={accountId} />
          <label className="field grow">
            <span>Extrato OFX de {accounts.find((a) => a.id === accountId)?.name}</span>
            <input className="input" type="file" name="file" accept=".ofx,.OFX,application/x-ofx" required />
          </label>
          <button className="btn-primary">Importar extrato</button>
        </form>
      )}
      {txs.length === 0 ? (
        <EmptyState title="Tudo conciliado nesta conta.">Importe um novo extrato quando quiser conferir as próximas movimentações.</EmptyState>
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Data</th><th>Movimentação no banco</th><th className="r">Valor</th><th className="min-w-72">Corresponde a</th></tr></thead>
            <tbody>
              {txs.map((t) => {
                const kind = t.amount_cents > 0 ? "receivable" : "payable";
                const sug = suggestions.get(t.fitid);
                const s = sug ? byId.get(sug) : undefined;
                const candidates = open
                  .filter((e) => e.kind === kind && openCents(e) >= Math.abs(t.amount_cents))
                  .sort((a, b) => Math.abs(daysBetween(a.due_date, t.posted_at)) - Math.abs(daysBetween(b.due_date, t.posted_at)))
                  .slice(0, 15);
                return (
                  <tr key={t.id}>
                    <td className="num whitespace-nowrap align-top">{formatDate(t.posted_at)}</td>
                    <td className="align-top">{t.memo || "—"}</td>
                    <td className="r align-top"><Money cents={t.amount_cents} signed /></td>
                    <td className="align-top">
                      {!canWrite ? <span className="text-muted">Pendente</span> : (
                        <div className="flex flex-col gap-2">
                          {s && (
                            <form action={reconcile.bind(null, companyId, t.id, s.id, accountId!)} className="flex items-center justify-between gap-2 rounded-[var(--radius-field)] bg-entrada-100 px-3 py-2">
                              <span className="text-sm">
                                <span className="font-medium">{s.description}</span>
                                <span className="block text-xs text-muted">vence {formatDate(s.due_date)}{s.contact && ` · ${s.contact.name}`}</span>
                              </span>
                              <button className="btn-primary px-3 py-1">Confirmar</button>
                            </form>
                          )}
                          <details>
                            <summary className="cursor-pointer text-sm text-acai-600">{s ? "Escolher outro" : "Escolher lançamento"}</summary>
                            <form action={reconcileFromForm.bind(null, companyId, t.id, accountId!)} className="mt-2 flex gap-2">
                              <select name="entry_id" className="input" required defaultValue="">
                                <option value="" disabled>Selecione</option>
                                {candidates.map((e) => (
                                  <option key={e.id} value={e.id}>{formatDate(e.due_date)} · {e.description} · {formatBRL(openCents(e))}</option>
                                ))}
                              </select>
                              <button className="btn-secondary">Conciliar</button>
                            </form>
                          </details>
                          <details>
                            <summary className="cursor-pointer text-sm text-acai-600">Criar lançamento a partir desta movimentação</summary>
                            <form action={createFromTransaction.bind(null, companyId, t.id, accountId!)} className="mt-2 grid gap-2">
                              <input className="input" name="description" defaultValue={t.memo ?? ""} />
                              <CategorySelect categories={categories} kind={kind === "receivable" ? "income" : "expense"} />
                              <button className="btn-secondary">Criar e conciliar</button>
                            </form>
                          </details>
                          <form action={ignoreTransaction.bind(null, companyId, t.id, accountId!)}>
                            <button className="text-xs text-muted underline">Ignorar (ex.: transferência entre contas)</button>
                          </form>
                        </div>
                      )}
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
