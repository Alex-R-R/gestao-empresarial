import { notFound } from "next/navigation";
import { Flash, Money, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { centsInput } from "@/lib/forms";
import { getCompanyContext } from "@/lib/session";
import type { BankAccount } from "@/lib/types";
import { saveBankAccount } from "../actions";

export const metadata = { title: "Contas bancárias" };

export default async function ContasPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/contas"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  const [{ data: accts }, { data: paid }] = await Promise.all([
    ctx.supabase.from("bank_accounts").select("*").eq("company_id", companyId).order("archived").order("name"),
    ctx.supabase.from("financial_entries").select("kind, paid_cents, bank_account_id, paid_at").eq("company_id", companyId).gt("paid_cents", 0),
  ]);
  const accounts = (accts ?? []) as BankAccount[];
  const balance = (a: BankAccount) =>
    a.initial_balance_cents +
    (paid ?? [])
      .filter((p) => p.bank_account_id === a.id && p.paid_at >= a.initial_balance_date)
      .reduce((s, p) => s + (p.kind === "receivable" ? p.paid_cents : -p.paid_cents), 0);
  const canWrite = ctx.can("finance:write");

  return (
    <>
      <PageHeader title="Contas bancárias" description="O saldo soma o saldo inicial e tudo o que foi pago ou recebido em cada conta desde a data do saldo inicial." />
      <Flash sp={sp} />
      <TableWrap>
        <table className="table">
          <thead><tr><th>Conta</th><th className="hidden sm:table-cell">Banco / agência / conta</th><th className="hidden sm:table-cell">Saldo inicial</th><th className="r">Saldo atual</th></tr></thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className={a.archived ? "text-muted" : ""}>
                <td>
                  {canWrite ? (
                    <details>
                      <summary className="cursor-pointer font-medium">{a.name}{a.archived && " (arquivada)"}</summary>
                      <AccountForm companyId={companyId} account={a} />
                    </details>
                  ) : a.name}
                </td>
                <td className="hidden sm:table-cell num">{[a.bank_code, a.agency, a.account_number].filter(Boolean).join(" / ") || "—"}</td>
                <td className="hidden sm:table-cell num"><Money cents={a.initial_balance_cents} /> em {formatDate(a.initial_balance_date)}</td>
                <td className="r font-semibold"><Money cents={balance(a)} signed /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      {canWrite && (
        <section className="panel mt-8 p-5">
          <h2 className="mb-4 text-lg font-bold text-rio-950">Nova conta</h2>
          <AccountForm companyId={companyId} />
        </section>
      )}
    </>
  );
}

function AccountForm({ companyId, account }: { companyId: string; account?: BankAccount }) {
  return (
    <form action={saveBankAccount.bind(null, companyId, account?.id ?? null)} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="field"><span>Nome</span><input className="input" name="name" defaultValue={account?.name} required placeholder="Ex.: Itaú PJ" /></label>
      <label className="field"><span>Código do banco</span><input className="input num" name="bank_code" defaultValue={account?.bank_code ?? ""} /></label>
      <label className="field"><span>Agência</span><input className="input num" name="agency" defaultValue={account?.agency ?? ""} /></label>
      <label className="field"><span>Conta</span><input className="input num" name="account_number" defaultValue={account?.account_number ?? ""} /></label>
      <label className="field"><span>Saldo inicial (R$)</span><input className="input num" name="initial_balance" defaultValue={centsInput(account?.initial_balance_cents ?? 0)} /></label>
      <label className="field"><span>Data do saldo inicial</span><input className="input" type="date" name="initial_balance_date" defaultValue={account?.initial_balance_date ?? todayISO()} /></label>
      {account && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="archived" defaultChecked={account.archived} className="size-4 accent-acai-600" /> Arquivada</label>}
      <div className="sm:col-span-3"><button className="btn-primary">{account ? "Salvar conta" : "Adicionar conta"}</button></div>
    </form>
  );
}
