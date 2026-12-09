import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, Flash, PageHeader, Tabs, TableWrap, type SearchParams } from "@/components/ui";
import { formatDocument } from "@/lib/br-documents";
import { getCompanyContext } from "@/lib/session";
import type { Contact } from "@/lib/types";

export const metadata = { title: "Clientes e fornecedores" };

const KIND_LABEL = { customer: "Cliente", supplier: "Fornecedor", both: "Cliente e fornecedor" } as const;

export default async function ContatosPage({ params, searchParams }: PageProps<"/[companyId]/contatos"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (ctx.role === "client") notFound();
  const tipo = sp.tipo === "fornecedores" ? "supplier" : sp.tipo === "clientes" ? "customer" : null;
  const q = typeof sp.q === "string" ? sp.q.trim().replace(/[%,()]/g, "") : "";
  const base = `/${companyId}/contatos`;
  let query = ctx.supabase.from("contacts").select("*").eq("company_id", companyId).order("name").limit(500);
  if (tipo) query = query.in("kind", [tipo, "both"]);
  if (q) query = query.or(`name.ilike.%${q}%,document.ilike.%${q}%,email.ilike.%${q}%`);
  const { data } = await query;
  const contacts = (data ?? []) as Contact[];
  const canWrite = ctx.can("sales:write") || ctx.can("finance:write");

  return (
    <>
      <PageHeader title="Clientes e fornecedores" actions={canWrite && <Link href={`${base}/novo`} className="btn-primary">Novo contato</Link>} />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs
          current={sp.tipo === "fornecedores" ? "fornecedores" : sp.tipo === "clientes" ? "clientes" : "todos"}
          items={[
            { key: "todos", label: "Todos", href: base },
            { key: "clientes", label: "Clientes", href: `${base}?tipo=clientes` },
            { key: "fornecedores", label: "Fornecedores", href: `${base}?tipo=fornecedores` },
          ]}
        />
        <form>
          {tipo && <input type="hidden" name="tipo" value={sp.tipo as string} />}
          <input className="input" name="q" defaultValue={q} placeholder="Buscar nome, CPF/CNPJ ou e-mail" aria-label="Buscar" />
        </form>
      </div>
      {contacts.length === 0 ? (
        <EmptyState title="Nenhum contato encontrado." action={canWrite && <Link href={`${base}/novo`} className="btn-primary">Cadastrar contato</Link>} />
      ) : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Nome</th><th className="hidden sm:table-cell">CPF/CNPJ</th><th className="hidden md:table-cell">Contato</th><th>Tipo</th></tr></thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`${base}/${c.id}`} className="font-medium hover:underline">{c.name}</Link></td>
                  <td className="num hidden sm:table-cell">{c.document ? formatDocument(c.document) : "—"}</td>
                  <td className="hidden text-muted md:table-cell">{[c.email, c.phone].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="text-muted">{KIND_LABEL[c.kind]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
