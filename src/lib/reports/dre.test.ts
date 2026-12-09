import { describe, expect, it } from "vitest";
import { buildDRE, type DreEntry } from "./dre";

const e = (kind: "receivable" | "payable", cents: number, group: DreEntry["dreGroup"], date = "2026-11-10", category = "Cat"): DreEntry => ({
  kind, amountCents: cents, dreGroup: group, competenceDate: date, categoryName: category,
});

describe("buildDRE", () => {
  const entries = [
    e("receivable", 1_000_000, "receita_bruta"),
    e("payable", 60_000, "deducoes"),
    e("payable", 300_000, "custos"),
    e("payable", 200_000, "despesas_operacionais"),
    e("receivable", 5_000, "receitas_financeiras"),
    e("payable", 15_000, "despesas_financeiras"),
    e("payable", 30_000, "impostos_lucro"),
    e("receivable", 999_999, "receita_bruta", "2026-12-01"),
  ];
  const d = buildDRE(entries, "2026-11-01", "2026-11-30");

  it("calcula as linhas do DRE por competência", () => {
    expect(d).toMatchObject({
      receitaBruta: 1_000_000,
      deducoes: 60_000,
      receitaLiquida: 940_000,
      custos: 300_000,
      lucroBruto: 640_000,
      despesasOperacionais: 200_000,
      resultadoOperacional: 440_000,
      resultadoFinanceiro: -10_000,
      resultadoAntesImpostos: 430_000,
      impostosLucro: 30_000,
      lucroLiquido: 400_000,
    });
  });
  it("ignora o que está fora do período", () => expect(d.receitaBruta).toBe(1_000_000));
  it("estorno numa categoria de despesa reduz a despesa", () => {
    const r = buildDRE([e("payable", 1000, "custos"), e("receivable", 200, "custos")], "2026-11-01", "2026-11-30");
    expect(r.custos).toBe(800);
  });
  it("sem categoria vai para receita bruta ou despesas operacionais e é contado", () => {
    const r = buildDRE(
      [{ kind: "receivable", amountCents: 100, dreGroup: null, competenceDate: "2026-11-02", categoryName: null }, { kind: "payable", amountCents: 40, dreGroup: null, competenceDate: "2026-11-02", categoryName: null }],
      "2026-11-01", "2026-11-30",
    );
    expect(r.receitaBruta).toBe(100);
    expect(r.despesasOperacionais).toBe(40);
    expect(r.unclassified).toBe(2);
  });
  it("detalha por categoria", () => {
    const r = buildDRE([e("payable", 100, "despesas_operacionais", "2026-11-01", "Aluguel"), e("payable", 50, "despesas_operacionais", "2026-11-02", "Aluguel")], "2026-11-01", "2026-11-30");
    expect(r.lines.despesas_operacionais).toEqual([{ category: "Aluguel", cents: 150 }]);
  });
});
