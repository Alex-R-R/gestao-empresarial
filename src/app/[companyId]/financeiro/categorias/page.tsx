import { notFound } from "next/navigation";
import { Flash, PageHeader, type SearchParams } from "@/components/ui";
import { DRE_GROUP_LABEL } from "@/lib/reports/labels";
import { getCompanyContext } from "@/lib/session";
import type { Category, DreGroup } from "@/lib/types";
import { saveCategory } from "../actions";

export const metadata = { title: "Categorias" };

export default async function CategoriasPage({ params, searchParams }: PageProps<"/[companyId]/financeiro/categorias"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  const { data } = await ctx.supabase.from("categories").select("*").eq("company_id", companyId).order("archived").order("name");
  const cats = (data ?? []) as Category[];
  const canWrite = ctx.can("finance:write");

  return (
    <>
      <PageHeader title="Categorias" description="Cada categoria aponta para uma linha do DRE." />
      <Flash sp={sp} />
      <div className="grid gap-6 md:grid-cols-2">
        {(["income", "expense"] as const).map((kind) => (
          <section key={kind} className="panel p-5">
            <h2 className="mb-3 text-lg font-bold text-rio-950">{kind === "income" ? "Receitas" : "Despesas"}</h2>
            <ul className="divide-y divide-line">
              {cats.filter((c) => c.kind === kind).map((c) => (
                <li key={c.id} className={`py-2 ${c.archived ? "text-muted" : ""}`}>
                  {canWrite ? (
                    <details>
                      <summary className="cursor-pointer">
                        {c.name} <span className="text-xs text-muted">· {DRE_GROUP_LABEL[c.dre_group]}{c.archived && " · arquivada"}</span>
                      </summary>
                      <CategoryForm companyId={companyId} category={c} kind={kind} />
                    </details>
                  ) : (
                    <>{c.name} <span className="text-xs text-muted">· {DRE_GROUP_LABEL[c.dre_group]}</span></>
                  )}
                </li>
              ))}
            </ul>
            {canWrite && (
              <details className="mt-4">
                <summary className="btn-ghost cursor-pointer">Adicionar categoria</summary>
                <CategoryForm companyId={companyId} kind={kind} />
              </details>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

const GROUPS: Record<"income" | "expense", DreGroup[]> = {
  income: ["receita_bruta", "receitas_financeiras"],
  expense: ["deducoes", "custos", "despesas_operacionais", "despesas_financeiras", "impostos_lucro"],
};

function CategoryForm({ companyId, category, kind }: { companyId: string; category?: Category; kind: "income" | "expense" }) {
  return (
    <form action={saveCategory.bind(null, companyId)} className="mt-3 grid gap-3 sm:grid-cols-2">
      {category && <input type="hidden" name="id" value={category.id} />}
      <input type="hidden" name="kind" value={kind} />
      <label className="field"><span>Nome</span><input className="input" name="name" defaultValue={category?.name} required /></label>
      <label className="field">
        <span>Linha do DRE</span>
        <select className="input" name="dre_group" defaultValue={category?.dre_group ?? GROUPS[kind][0]}>
          {GROUPS[kind].map((g) => <option key={g} value={g}>{DRE_GROUP_LABEL[g]}</option>)}
        </select>
      </label>
      {category && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="archived" defaultChecked={category.archived} className="size-4 accent-acai-600" /> Arquivada</label>}
      <div className="sm:col-span-2"><button className="btn-primary">Salvar</button></div>
    </form>
  );
}
