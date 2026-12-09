import Link from "next/link";
import { BalanceChart } from "@/components/balance-chart";
import { Money, PageHeader, TableWrap } from "@/components/ui";
import { addDaysISO, formatDate, todayISO } from "@/lib/dates";
import { cashflow } from "@/lib/finance/cashflow";
import { loadCashflowData } from "@/lib/finance/load";
import { openCents } from "@/lib/finance/status";
import { getCompanyContext } from "@/lib/session";

export default async function PainelPage({ params }: PageProps<"/[companyId]">) {
  const { companyId } = await params;
  const ctx = await getCompanyContext(companyId);
  const base = `/${companyId}`;

  if (!ctx.can("finance:read")) {
    return (
      <>
        <PageHeader title={ctx.company.name} description="Escolha por onde começar." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href={`${base}/vendas`} className="panel p-5 hover:border-acai-600">
            <h2 className="font-bold text-rio-950">{ctx.role === "client" ? "Meus pedidos" : "Vendas e orçamentos"}</h2>
            <p className="text-sm text-muted">{ctx.role === "client" ? "Orçamentos e pedidos feitos para você." : "Crie orçamentos e acompanhe pedidos."}</p>
          </Link>
          {ctx.role === "client" ? (
            <Link href={`${base}/financeiro/receber`} className="panel p-5 hover:border-acai-600">
              <h2 className="font-bold text-rio-950">Minhas cobranças</h2>
              <p className="text-sm text-muted">Parcelas em aberto e pagas.</p>
            </Link>
          ) : (
            <Link href={`${base}/estoque/produtos`} className="panel p-5 hover:border-acai-600">
              <h2 className="font-bold text-rio-950">Produtos e estoque</h2>
              <p className="text-sm text-muted">Cadastro, preços e saldo em estoque.</p>
            </Link>
          )}
        </div>
      </>
    );
  }

  const today = todayISO();
  const in30 = addDaysISO(today, 30);
  const { opening, entries } = await loadCashflowData(ctx);
  const days = cashflow(opening, entries, { from: addDaysISO(today, -14), to: in30, today, granularity: "day" });
  const nowBalance = days.find((d) => d.period === today)?.balanceCents ?? opening;
  const end = days[days.length - 1]?.balanceCents ?? nowBalance;

  const { data: upcoming } = await ctx.supabase
    .from("financial_entries")
    .select("id, kind, description, amount_cents, paid_cents, due_date, contact:contacts(name)")
    .eq("company_id", companyId)
    .lte("due_date", in30)
    .gt("open_cents", 0)
    .order("due_date")
    .limit(500);
  const pending = (upcoming ?? []).filter((e) => openCents(e) > 0) as unknown as {
    id: string; kind: "receivable" | "payable"; description: string; amount_cents: number; paid_cents: number; due_date: string; contact: { name: string } | null;
  }[];
  const sum = (k: string, pred: (d: string) => boolean) =>
    pending.filter((e) => e.kind === k && pred(e.due_date)).reduce((s, e) => s + openCents(e), 0);
  const overdueIn = sum("receivable", (d) => d < today);
  const overdueOut = sum("payable", (d) => d < today);
  const nextIn = sum("receivable", (d) => d >= today);
  const nextOut = sum("payable", (d) => d >= today);

  return (
    <>
      <PageHeader title={ctx.company.name} description={`Posição de ${formatDate(today)}.`} />
      <section className="mb-6 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="flex flex-col justify-between rounded-[var(--radius-panel)] bg-rio-900 p-6 text-white">
          <div>
            <p className="text-sm text-rio-100/80">Saldo em caixa hoje</p>
            <p className="font-display text-4xl font-bold tracking-tight num sm:text-5xl"><Money cents={nowBalance} /></p>
          </div>
          <p className="mt-6 text-sm text-rio-100/80">
            Previsto para {formatDate(in30)}: <span className={`font-semibold num ${end < 0 ? "text-[#ffb4a3]" : "text-white"}`}><Money cents={end} /></span>
          </p>
        </div>
        <BalanceChart rows={days} label={formatDate} />
      </section>

      <dl className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat href={`${base}/financeiro/receber?status=vencidos`} label="A receber vencido" cents={overdueIn} tone="text-saida" />
        <Stat href={`${base}/financeiro/pagar?status=vencidos`} label="A pagar vencido" cents={overdueOut} tone="text-saida" />
        <Stat href={`${base}/financeiro/receber?status=abertos`} label="A receber em 30 dias" cents={nextIn} tone="text-entrada" />
        <Stat href={`${base}/financeiro/pagar?status=abertos`} label="A pagar em 30 dias" cents={nextOut} />
      </dl>

      <h2 className="mb-3 text-lg font-bold text-rio-950">Próximos vencimentos</h2>
      {pending.length === 0 ? (
        <p className="text-muted">Nenhum vencimento nos próximos 30 dias.</p>
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Vencimento</th><th>Descrição</th><th className="r">Valor em aberto</th></tr></thead>
            <tbody>
              {pending.slice(0, 12).map((e) => (
                <tr key={e.id}>
                  <td className={`num whitespace-nowrap ${e.due_date < today ? "font-semibold text-saida" : ""}`}>{formatDate(e.due_date)}</td>
                  <td>
                    <Link href={`${base}/financeiro/titulo/${e.id}`} className="hover:underline">{e.description}</Link>
                    {e.contact && <span className="block text-xs text-muted">{e.contact.name}</span>}
                  </td>
                  <td className="r"><Money cents={e.kind === "receivable" ? openCents(e) : -openCents(e)} signed /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}

function Stat({ href, label, cents, tone = "" }: { href: string; label: string; cents: number; tone?: string }) {
  return (
    <Link href={href} className="panel block px-4 py-3 hover:border-acai-600">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-xl font-semibold ${tone}`}><Money cents={cents} /></dd>
    </Link>
  );
}
