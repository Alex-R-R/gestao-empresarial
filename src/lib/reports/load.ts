import type { CompanyContext } from "@/lib/session";
import type { DreGroup } from "@/lib/types";
import { buildDRE, type DRE, type DreEntry } from "./dre";

export async function loadDreEntries(ctx: CompanyContext, from: string, to: string): Promise<DreEntry[]> {
  // Agregado no banco por mês/grupo/categoria: não sofre o limite de linhas da API.
  const { data } = await ctx.supabase.rpc("dre_summary", { company: ctx.company.id, date_from: from, date_to: to });
  return ((data ?? []) as { month: string; kind: "receivable" | "payable"; dre_group: DreGroup | null; category_name: string | null; cents: number }[]).map((r) => ({
    kind: r.kind,
    amountCents: Number(r.cents),
    competenceDate: r.month,
    dreGroup: r.dre_group,
    categoryName: r.category_name,
  }));
}

/** Um DRE por mês do ano, mais o total do ano. */
export async function yearlyDRE(ctx: CompanyContext, year: number) {
  const entries = await loadDreEntries(ctx, `${year}-01-01`, `${year}-12-31`);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    const last = new Date(Date.UTC(year, i + 1, 0)).getUTCDate();
    return buildDRE(entries, `${year}-${m}-01`, `${year}-${m}-${last}`);
  });
  return { months, total: buildDRE(entries, `${year}-01-01`, `${year}-12-31`) };
}

export type DreRow = { label: string; key: keyof DRE; group?: DreGroup; strong?: boolean; negative?: boolean };

export const DRE_ROWS: DreRow[] = [
  { label: "Receita bruta", key: "receitaBruta", group: "receita_bruta" },
  { label: "(−) Deduções", key: "deducoes", group: "deducoes", negative: true },
  { label: "Receita líquida", key: "receitaLiquida", strong: true },
  { label: "(−) Custos", key: "custos", group: "custos", negative: true },
  { label: "Lucro bruto", key: "lucroBruto", strong: true },
  { label: "(−) Despesas operacionais", key: "despesasOperacionais", group: "despesas_operacionais", negative: true },
  { label: "Resultado operacional", key: "resultadoOperacional", strong: true },
  { label: "(+) Receitas financeiras", key: "receitasFinanceiras", group: "receitas_financeiras" },
  { label: "(−) Despesas financeiras", key: "despesasFinanceiras", group: "despesas_financeiras", negative: true },
  { label: "Resultado antes do IR/CSLL", key: "resultadoAntesImpostos", strong: true },
  { label: "(−) IR e CSLL", key: "impostosLucro", group: "impostos_lucro", negative: true },
  { label: "Lucro líquido", key: "lucroLiquido", strong: true },
];
