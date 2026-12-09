import { describe, expect, it } from "vitest";
import { suggestMatches } from "./reconcile";

const entry = (id: string, kind: "receivable" | "payable", amount: number, due: string) => ({
  id, kind, amount_cents: amount, paid_cents: 0, due_date: due,
});

describe("suggestMatches", () => {
  it("casa crédito com conta a receber de mesmo valor e data próxima", () => {
    const m = suggestMatches(
      [{ fitid: "T1", postedAt: "2026-12-02", amountCents: 150000 }],
      [entry("R1", "receivable", 150000, "2026-12-01"), entry("P1", "payable", 150000, "2026-12-02")],
    );
    expect(m.get("T1")).toBe("R1");
  });
  it("casa débito com conta a pagar", () => {
    const m = suggestMatches([{ fitid: "T1", postedAt: "2026-12-03", amountCents: -123456 }], [entry("P1", "payable", 123456, "2026-12-05")]);
    expect(m.get("T1")).toBe("P1");
  });
  it("ignora datas além de 5 dias", () => {
    const m = suggestMatches([{ fitid: "T1", postedAt: "2026-12-20", amountCents: -100 }], [entry("P1", "payable", 100, "2026-12-01")]);
    expect(m.has("T1")).toBe(false);
  });
  it("cada título casa uma vez só, pela data mais próxima", () => {
    const m = suggestMatches(
      [
        { fitid: "A", postedAt: "2026-12-01", amountCents: -100 },
        { fitid: "B", postedAt: "2026-12-04", amountCents: -100 },
      ],
      [entry("P1", "payable", 100, "2026-12-04")],
    );
    expect(m.get("B")).toBe("P1");
    expect(m.has("A")).toBe(false);
  });
  it("usa o saldo em aberto de títulos parcialmente pagos", () => {
    const m = suggestMatches(
      [{ fitid: "T", postedAt: "2026-12-01", amountCents: 600 }],
      [{ id: "R", kind: "receivable", amount_cents: 1000, paid_cents: 400, due_date: "2026-12-01" }],
    );
    expect(m.get("T")).toBe("R");
  });
});
