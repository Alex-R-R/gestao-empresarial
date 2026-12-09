import { Sidebar, type NavSection } from "@/components/sidebar";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { BRAND } from "@/lib/brand";
import { getCompanyContext } from "@/lib/session";
import { companyThemeStyle } from "@/lib/theme/theme";
import { signOut } from "../(auth)/actions";

export default async function CompanyLayout({ children, params }: LayoutProps<"/[companyId]">) {
  const { companyId } = await params;
  const ctx = await getCompanyContext(companyId);
  const base = `/${companyId}`;
  const sections: NavSection[] = [
    { title: "Início", items: [{ href: base, label: "Painel" }] },
  ];
  if (ctx.can("finance:read")) {
    sections.push({
      title: "Financeiro",
      items: [
        { href: `${base}/financeiro/receber`, label: "Contas a receber" },
        { href: `${base}/financeiro/pagar`, label: "Contas a pagar" },
        { href: `${base}/financeiro/fluxo-de-caixa`, label: "Fluxo de caixa" },
        { href: `${base}/financeiro/conciliacao`, label: "Conciliação bancária" },
        { href: `${base}/financeiro/contas`, label: "Contas bancárias" },
        { href: `${base}/financeiro/categorias`, label: "Categorias" },
      ],
    });
  } else if (ctx.role === "client") {
    sections.push({ title: "Financeiro", items: [{ href: `${base}/financeiro/receber`, label: "Minhas cobranças" }] });
  }
  sections.push({
    title: "Vendas",
    items: ctx.role === "client"
      ? [{ href: `${base}/vendas`, label: "Meus pedidos" }]
      : [
          { href: `${base}/vendas`, label: "Vendas e orçamentos" },
          { href: `${base}/contatos`, label: "Clientes e fornecedores" },
        ],
  });
  if (ctx.can("stock:read")) {
    sections.push({
      title: "Estoque",
      items: [
        { href: `${base}/estoque/produtos`, label: "Produtos e serviços" },
        { href: `${base}/estoque/movimentacoes`, label: "Movimentações" },
      ],
    });
  }
  if (ctx.can("reports:read")) {
    sections.push({
      title: "Relatórios",
      items: [
        { href: `${base}/relatorios/dre`, label: "DRE" },
        { href: `${base}/relatorios/vendas`, label: "Vendas por período" },
      ],
    });
  }
  if (ctx.can("settings:write")) {
    sections.push({
      title: "Configurações",
      items: [
        { href: `${base}/configuracoes/empresa`, label: "Dados da empresa" },
        { href: `${base}/configuracoes/equipe`, label: "Equipe e acessos" },
      ],
    });
  }

  return (
    <div className="min-h-screen lg:flex" style={companyThemeStyle(ctx.company.theme)}>
      <Sidebar
        brand={BRAND.name}
        companyName={ctx.company.name}
        roleLabel={ROLE_LABELS[ctx.role]}
        sections={sections}
        signOut={signOut}
      />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
