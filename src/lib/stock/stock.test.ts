import { describe, expect, it } from "vitest";
import { stockBalance, validateProduct } from "./stock";

describe("stockBalance", () => {
  it("soma movimentações por produto", () => {
    const b = stockBalance([
      { product_id: "a", quantity: 10 },
      { product_id: "a", quantity: -3.5 },
      { product_id: "b", quantity: 2 },
    ]);
    expect(b.get("a")).toBe(6.5);
    expect(b.get("b")).toBe(2);
  });
  it("evita resíduo de ponto flutuante", () => {
    const b = stockBalance([{ product_id: "a", quantity: 0.1 }, { product_id: "a", quantity: 0.2 }]);
    expect(b.get("a")).toBe(0.3);
  });
});

describe("validateProduct", () => {
  const base = { kind: "product" as const, name: "Porta-retrato 20x30", unit: "UN", price_cents: 5000, cost_cents: 2000, ncm: "44140000", service_code: null };
  it("aceita produto completo", () => expect(validateProduct(base)).toEqual([]));
  it("exige NCM de 8 dígitos para produto", () => {
    expect(validateProduct({ ...base, ncm: "4414" })).toContain("NCM deve ter 8 dígitos.");
    expect(validateProduct({ ...base, ncm: null })).toContain("NCM deve ter 8 dígitos.");
  });
  it("exige código de serviço para serviço", () => {
    expect(validateProduct({ ...base, kind: "service", ncm: null })).toContain("Informe o código do serviço (LC 116), ex.: 17.01.");
    expect(validateProduct({ ...base, kind: "service", ncm: null, service_code: "17.01" })).toEqual([]);
  });
  it("exige nome", () => expect(validateProduct({ ...base, name: " " })).toContain("Informe o nome."));
});
