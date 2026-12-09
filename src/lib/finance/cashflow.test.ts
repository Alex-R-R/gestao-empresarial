import { describe, expect, it } from "vitest";
import { cashflow } from "./cashflow";

const paid = (kind: "receivable" | "payable", cents: number, date: string) => ({
  kind, amount_cents: cents, paid_cents: cents, paid_at: date, due_date: date,
});
const open = (kind: "receivable" | "payable", cents: number, due: string) => ({
  kind, amount_cents: cents, paid_cents: 0, paid_at: null, due_date: due,
});

describe("cashflow mensal", () => {
  const entries = [
    paid("receivable", 10000, "2026-10-05"),
    paid("payable", 3000, "2026-10-20"),
    paid("receivable", 5000, "2026-11-10"),
    open("receivable", 7000, "2026-12-15"),
    open("payable", 2000, "2027-01-05"),
  ];
  const rows = cashflow(1000, entries, { from: "2026-10-01", to: "2027-01-31", today: "2026-12-09", granularity: "month" });

  it("gera um período por mês", () => expect(rows.map((r) => r.period)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]));
  it("acumula o saldo a partir do saldo inicial", () => {
    expect(rows.map((r) => r.balanceCents)).toEqual([8000, 13000, 20000, 18000]);
  });
  it("separa entradas e saídas", () => {
    expect(rows[0]).toMatchObject({ inCents: 10000, outCents: 3000 });
  });
  it("marca meses futuros como previstos", () => {
    expect(rows.map((r) => r.projected)).toEqual([false, false, true, true]);
  });
});

describe("cashflow diário", () => {
  it("títulos vencidos em aberto entram como previstos para hoje", () => {
    const rows = cashflow(0, [open("payable", 500, "2026-12-01")], { from: "2026-12-08", to: "2026-12-10", today: "2026-12-09", granularity: "day" });
    expect(rows.map((r) => [r.period, r.outCents])).toEqual([["2026-12-08", 0], ["2026-12-09", 500], ["2026-12-10", 0]]);
  });
  it("saldo antes do período entra no saldo inicial", () => {
    const rows = cashflow(100, [paid("receivable", 50, "2026-11-01")], { from: "2026-12-01", to: "2026-12-01", today: "2026-12-09", granularity: "day" });
    expect(rows[0].balanceCents).toBe(150);
  });
});
