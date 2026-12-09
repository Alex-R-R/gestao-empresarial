import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, PageHeader, type SearchParams } from "@/components/ui";
import { addDaysISO, todayISO } from "@/lib/dates";
import { getCompanyContext } from "@/lib/session";
import { saveSale } from "../actions";
import { SaleEditor } from "../sale-editor";
import { loadEditorData } from "../_data";

export const metadata = { title: "Novo orçamento" };

export default async function NovaVendaPage({ params, searchParams }: PageProps<"/[companyId]/vendas/nova"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("sales:write")) notFound();
  const { products, contacts } = await loadEditorData(ctx);
  const today = todayISO();
  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/${companyId}/vendas`} className="text-acai-600 hover:underline">‹ Vendas e orçamentos</Link></p>
      <PageHeader title="Novo orçamento" />
      <Flash sp={sp} />
      <SaleEditor
        action={saveSale.bind(null, companyId, null)}
        products={products}
        contacts={contacts}
        newContactHref={`/${companyId}/contatos/novo?next=${encodeURIComponent(`/${companyId}/vendas/nova`)}`}
        submitLabel="Salvar orçamento"
        initial={{
          contact_id: typeof sp.contato === "string" ? sp.contato : "",
          issue_date: today,
          valid_until: addDaysISO(today, 15),
          discount: "",
          payment_terms: "",
          notes: "",
          items: [],
        }}
      />
    </>
  );
}
