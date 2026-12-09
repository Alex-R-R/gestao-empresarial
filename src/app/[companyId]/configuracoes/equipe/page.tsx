import { notFound } from "next/navigation";
import { Flash, PageHeader, TableWrap, type SearchParams } from "@/components/ui";
import { ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import { getCompanyContext } from "@/lib/session";
import { cancelInvite, inviteMember, removeMember } from "../actions";

export const metadata = { title: "Equipe e acessos" };

const ROLE_HELP: Record<Role, string> = {
  owner: "Acesso total.",
  admin: "Acesso total, incluindo equipe e dados da empresa.",
  finance: "Financeiro e relatórios; vê vendas.",
  sales: "Vendas, clientes, produtos e estoque.",
  accountant: "Vê tudo, não altera nada.",
  client: "Vê só os próprios pedidos e cobranças.",
};

export default async function EquipePage({ params, searchParams }: PageProps<"/[companyId]/configuracoes/equipe"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const { supabase, can, user } = await getCompanyContext(companyId);
  if (!can("settings:write")) notFound();

  const [{ data: members }, { data: invites }, { data: customers }] = await Promise.all([
    supabase.from("memberships").select("user_id, role, contact_id").eq("company_id", companyId).order("created_at"),
    supabase.from("invitations").select("id, email, role").eq("company_id", companyId).order("created_at"),
    supabase.from("contacts").select("id, name").eq("company_id", companyId).in("kind", ["customer", "both"]).order("name"),
  ]);
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, email, full_name").in("id", ids) : { data: [] };
  const profileOf = new Map((profiles ?? []).map((p) => [p.id, p]));
  const contactName = new Map((customers ?? []).map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Equipe e acessos" description="Quem pode ver e alterar os dados desta empresa." />
      <Flash sp={sp} />
      <TableWrap>
        <table className="table">
          <thead><tr><th>Pessoa</th><th>Perfil</th><th className="w-24" /></tr></thead>
          <tbody>
            {(members ?? []).map((m) => {
              const p = profileOf.get(m.user_id);
              const removable = m.role !== "owner" && m.user_id !== user.id;
              return (
                <tr key={m.user_id}>
                  <td>
                    <span className="block font-medium">{p?.full_name || p?.email}</span>
                    {p?.full_name && <span className="text-xs text-muted">{p.email}</span>}
                  </td>
                  <td>
                    {ROLE_LABELS[m.role as Role]}
                    {m.contact_id && <span className="text-muted"> de {contactName.get(m.contact_id)}</span>}
                  </td>
                  <td className="text-right">
                    {removable && (
                      <form action={removeMember.bind(null, companyId, m.user_id)}>
                        <button className="btn-danger">Remover</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
            {(invites ?? []).map((i) => (
              <tr key={i.id} className="text-muted">
                <td>{i.email} <span className="text-xs">(convite pendente)</span></td>
                <td>{ROLE_LABELS[i.role as Role]}</td>
                <td className="text-right">
                  <form action={cancelInvite.bind(null, companyId, i.id)}><button className="btn-danger">Cancelar</button></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <section className="panel mt-8 p-5">
        <h2 className="mb-1 text-lg font-bold text-rio-950">Dar acesso a alguém</h2>
        <p className="mb-4 text-sm text-muted">Se a pessoa ainda não tem conta, o acesso é liberado quando ela se cadastrar com este e-mail.</p>
        <form action={inviteMember.bind(null, companyId)} className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required /></label>
          <label className="field">
            <span>Perfil</span>
            <select className="input" name="role" defaultValue="finance">
              {(Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== "owner").map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]} — {ROLE_HELP[r]}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Cliente (só para perfil Cliente)</span>
            <select className="input" name="contact_id" defaultValue="">
              <option value="">—</option>
              {(customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <div><button className="btn-primary">Dar acesso</button></div>
        </form>
      </section>
    </>
  );
}
