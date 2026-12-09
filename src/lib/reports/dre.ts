import type { DreGroup } from "@/lib/types";

export type DreEntry = {
  kind: "receivable" | "payable";
  amountCents: number;
  dreGroup: DreGroup | null;
  competenceDate: string;
  categoryName: string | null;
};

export type DRE = {
  receitaBruta: number;
  deducoes: number;
  receitaLiquida: number;
  custos: number;
  lucroBruto: number;
  despesasOperacionais: number;
  resultadoOperacional: number;
  receitasFinanceiras: number;
  despesasFinanceiras: number;
  resultadoFinanceiro: number;
  resultadoAntesImpostos: number;
  impostosLucro: number;
  lucroLiquido: number;
  unclassified: number;
  lines: Record<DreGroup, { category: string; cents: number }[]>;
};

const REVENUE_GROUPS: DreGroup[] = ["receita_bruta", "receitas_financeiras"];
const GROUPS: DreGroup[] = ["receita_bruta", "deducoes", "custos", "despesas_operacionais", "receitas_financeiras", "despesas_financeiras", "impostos_lucro"];

/**
 * DRE por competência (independe de pagamento). Grupos de receita somam recebíveis; grupos de despesa
 * somam pagáveis; lançamentos de sinal contrário no grupo (estornos) reduzem a linha.
 * Sem categoria: recebível → receita bruta, pagável → despesas operacionais.
 */
export function buildDRE(entries: DreEntry[], from: string, to: string): DRE {
  const totals = Object.fromEntries(GROUPS.map((g) => [g, 0])) as Record<DreGroup, number>;
  const byCat = Object.fromEntries(GROUPS.map((g) => [g, new Map<string, number>()])) as Record<DreGroup, Map<string, number>>;
  let unclassified = 0;

  for (const e of entries) {
    if (e.competenceDate < from || e.competenceDate > to) continue;
    let group = e.dreGroup;
    if (!group) {
      unclassified++;
      group = e.kind === "receivable" ? "receita_bruta" : "despesas_operacionais";
    }
    const signed = (e.kind === "receivable" ? 1 : -1) * e.amountCents;
    const value = REVENUE_GROUPS.includes(group) ? signed : -signed;
    totals[group] += value;
    const name = e.categoryName ?? "Sem categoria";
    byCat[group].set(name, (byCat[group].get(name) ?? 0) + value);
  }

  const receitaLiquida = totals.receita_bruta - totals.deducoes;
  const lucroBruto = receitaLiquida - totals.custos;
  const resultadoOperacional = lucroBruto - totals.despesas_operacionais;
  const resultadoFinanceiro = totals.receitas_financeiras - totals.despesas_financeiras;
  const resultadoAntesImpostos = resultadoOperacional + resultadoFinanceiro;

  return {
    receitaBruta: totals.receita_bruta,
    deducoes: totals.deducoes,
    receitaLiquida,
    custos: totals.custos,
    lucroBruto,
    despesasOperacionais: totals.despesas_operacionais,
    resultadoOperacional,
    receitasFinanceiras: totals.receitas_financeiras,
    despesasFinanceiras: totals.despesas_financeiras,
    resultadoFinanceiro,
    resultadoAntesImpostos,
    impostosLucro: totals.impostos_lucro,
    lucroLiquido: resultadoAntesImpostos - totals.impostos_lucro,
    unclassified,
    lines: Object.fromEntries(
      GROUPS.map((g) => [g, [...byCat[g]].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents)]),
    ) as DRE["lines"],
  };
}
