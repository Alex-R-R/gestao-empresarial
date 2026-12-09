import { describe, expect, it } from "vitest";
import { entryStatus, openCents } from "./status";

const e = (o: Partial<{ amount_cents: number; paid_cents: number; due_date: string }>) => ({
  amount_cents: 1000, paid_cents: 0, due_date: "2026-12-10", ...o,
});

describe("entryStatus", () => {
  it("em aberto antes do vencimento", () => expect(entryStatus(e({}), "2026-12-10")).toBe("open"));
  it("vencido depois do vencimento", () => expect(entryStatus(e({}), "2026-12-11")).toBe("overdue"));
  it("pago quando quitado", () => expect(entryStatus(e({ paid_cents: 1000 }), "2026-12-20")).toBe("paid"));
  it("parcial quando pago em parte", () => expect(entryStatus(e({ paid_cents: 400 }), "2026-12-01")).toBe("partial"));
  it("saldo em aberto", () => expect(openCents(e({ paid_cents: 400 }))).toBe(600));
});
