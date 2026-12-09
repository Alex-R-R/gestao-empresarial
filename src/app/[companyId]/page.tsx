import { PageHeader } from "@/components/ui";
import { getCompanyContext } from "@/lib/session";

export default async function PainelPage({ params }: PageProps<"/[companyId]">) {
  const { companyId } = await params;
  const { company } = await getCompanyContext(companyId);
  return <PageHeader title={company.name} description="Resumo do dia." />;
}
