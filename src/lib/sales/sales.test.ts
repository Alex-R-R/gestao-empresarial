import { describe, expect, it } from "vitest";
import { canTransition, installmentsFor, saleTotals } from "./sales";

describe("saleTotals", () => {
  it("multiplica quantidade por preço e desconta o item", () => {
    const t = saleTotals([{ quantity: 2, unitPriceCents: 1000, discountCents: 100 }, { quantity: 1, unitPriceCents: 500, discountCents: 0 }], 400);
    expect(t).toEqual({ itemsTotal: [1900, 500], subtotal: 2400, total: 2000 });
  });
  it("quantidade fracionada arredonda para o centavo", () => {
    expect(saleTotals([{ quantity: 1.5, unitPriceCents: 333, discountCents: 0 }], 0).itemsTotal).toEqual([500]);
  });
  it("desconto nunca deixa total negativo", () => {
    expect(saleTotals([{ quantity: 1, unitPriceCents: 100, discountCents: 500 }], 500).total).toBe(0);
  });
});

describe("installmentsFor", () => {
  it("parcelas somam o total", () => {
    const p = installmentsFor(1000, 3, "2026-12-10");
    expect(p.reduce((s, x) => s + x.amountCents, 0)).toBe(1000);
    expect(p.map((x) => x.dueDate)).toEqual(["2026-12-10", "2027-01-10", "2027-02-10"]);
  });
});

describe("canTransition", () => {
  it("orçamento vira pedido ou é cancelado", () => {
    expect(canTransition("quote", "order")).toBe(true);
    expect(canTransition("quote", "cancelled")).toBe(true);
  });
  it("pedido é concluído ou cancelado", () => {
    expect(canTransition("order", "done")).toBe(true);
    expect(canTransition("order", "cancelled")).toBe(true);
  });
  it("não volta de cancelado nem pula etapas", () => {
    expect(canTransition("cancelled", "order")).toBe(false);
    expect(canTransition("quote", "done")).toBe(false);
    expect(canTransition("done", "quote")).toBe(false);
  });
});
