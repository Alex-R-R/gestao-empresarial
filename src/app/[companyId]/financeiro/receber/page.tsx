import { notFound } from "next/navigation";
import type { SearchParams } from "@/components/ui";
import { getCompanyContext } from "@/lib/session";
import { EntriesList } from "../entries-list";

export const metadata = { title: "Contas a receber" };

export default async function Page({ params, searchParams }: PageProps<"/[companyId]/financeiro/receber"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can("finance:read") && ctx.role !== "client") notFound();
  return <EntriesList ctx={ctx} kind="receivable" sp={await searchParams} />;
}
