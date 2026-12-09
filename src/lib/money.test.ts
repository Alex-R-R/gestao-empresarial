import { describe, expect, it } from "vitest";
import { formatBRL, parseBRL, splitCents } from "./money";

const nbsp = (s: string) => s.replace(/ /g, " ");

describe("formatBRL", () => {
  it("formata centavos em reais", () => {
    expect(nbsp(formatBRL(123456))).toBe("R$ 1.234,56");
    expect(nbsp(formatBRL(0))).toBe("R$ 0,00");
  });
  it("formata negativos", () => {
    expect(nbsp(formatBRL(-500))).toBe("-R$ 5,00");
  });
});

describe("parseBRL", () => {
  it("aceita formato brasileiro", () => expect(parseBRL("1.234,56")).toBe(123456));
  it("aceita ponto decimal", () => expect(parseBRL("1234.56")).toBe(123456));
  it("aceita prefixo R$", () => expect(parseBRL("R$ 10")).toBe(1000));
  it("aceita negativos", () => expect(parseBRL("-12,5")).toBe(-1250));
  it("evita erro de ponto flutuante", () => expect(parseBRL("0,29")).toBe(29));
  it("rejeita lixo", () => expect(() => parseBRL("abc")).toThrow());
});

describe("splitCents", () => {
  it("distribui o resto nas primeiras parcelas", () => {
    expect(splitCents(1000, 3)).toEqual([334, 333, 333]);
  });
  it("soma exatamente o total", () => {
    const parts = splitCents(100001, 7);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100001);
  });
  it("rejeita número de partes inválido", () => {
    expect(() => splitCents(100, 0)).toThrow();
  });
});
