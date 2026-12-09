import { notFound } from "next/navigation";
import type { SearchParams } from "@/components/ui";
import { getCompanyContext } from "@/lib/session";
import { EntriesList } from "../entries-list";

export const metadata = { title: "Contas a pagar" };

export default async function Page({ params, searchParams }: PageProps<"/[companyId]/financeiro/pagar"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read")) notFound();
  return <EntriesList ctx={ctx} kind="payable" sp={await searchParams} />;
}
