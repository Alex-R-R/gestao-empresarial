import { addDaysISO, monthKey } from "@/lib/dates";

export type FlowEntry = {
  kind: "receivable" | "payable";
  amount_cents: number;
  paid_cents: number;
  paid_at: string | null;
  due_date: string;
};

export type CashflowRow = { period: string; inCents: number; outCents: number; balanceCents: number; projected: boolean };

type Options = { from: string; to: string; today: string; granularity: "day" | "month" };

/**
 * Fluxo de caixa: o que foi pago entra na data do pagamento (realizado); o que falta pagar entra
 * no vencimento, ou hoje se já venceu (previsto). Fluxos antes de `from` compõem o saldo inicial.
 */
export function cashflow(openingCents: number, entries: FlowEntry[], opts: Options): CashflowRow[] {
  const { from, to, today, granularity } = opts;
  const key = (d: string) => (granularity === "month" ? monthKey(d) : d);

  const flows: { date: string; cents: number }[] = [];
  for (const e of entries) {
    const sign = e.kind === "receivable" ? 1 : -1;
    if (e.paid_cents > 0 && e.paid_at) flows.push({ date: e.paid_at, cents: sign * e.paid_cents });
    const rest = e.amount_cents - e.paid_cents;
    if (rest > 0) flows.push({ date: e.due_date < today ? today : e.due_date, cents: sign * rest });
  }

  const periods: string[] = [];
  for (let d = from; d <= to; d = granularity === "month" ? nextMonthStart(d) : addDaysISO(d, 1)) {
    const k = key(d);
    if (periods[periods.length - 1] !== k) periods.push(k);
  }

  let balance = openingCents;
  const byPeriod = new Map(periods.map((p) => [p, { inCents: 0, outCents: 0 }]));
  for (const f of flows) {
    if (f.date < from) {
      balance += f.cents;
      continue;
    }
    if (f.date > to) continue;
    const bucket = byPeriod.get(key(f.date))!;
    if (f.cents > 0) bucket.inCents += f.cents;
    else bucket.outCents -= f.cents;
  }

  return periods.map((period) => {
    const b = byPeriod.get(period)!;
    balance += b.inCents - b.outCents;
    const periodEnd = granularity === "month" ? lastDayOfMonth(period) : period;
    return { period, ...b, balanceCents: balance, projected: periodEnd >= today };
  });
}

function nextMonthStart(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

function lastDayOfMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
