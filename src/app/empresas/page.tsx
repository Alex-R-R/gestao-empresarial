import Link from "next/link";
import { Flash, type SearchParams } from "@/components/ui";
import { ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import { BRAND } from "@/lib/brand";
import { formatDocument } from "@/lib/br-documents";
import { getUser } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { createCompany } from "./actions";

export const metadata = { title: "Empresas" };

export default async function EmpresasPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const user = await getUser();
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("memberships")
    .select("role, company:companies(id, name, cnpj)")
    .eq("user_id", user.id)
    .order("created_at");
  const memberships = (data ?? []) as unknown as { role: Role; company: { id: string; name: string; cnpj: string | null } }[];

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <div className="mb-8 flex items-center justify-between">
        <p className="font-display text-xl font-bold text-rio-900">{BRAND.name}</p>
        <form action={signOut}>
          <button className="btn-ghost">Sair</button>
        </form>
      </div>
      <h1 className="mb-6 text-3xl font-bold text-rio-950">Suas empresas</h1>
      <Flash sp={sp} />
      {memberships.length > 0 ? (
        <ul className="panel mb-10 divide-y divide-line">
          {memberships.map((m) => (
            <li key={m.company.id}>
              <Link href={`/${m.company.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-paper">
                <span>
                  <span className="block font-semibold text-ink">{m.company.name}</span>
                  {m.company.cnpj && <span className="num text-sm text-muted">{formatDocument(m.company.cnpj)}</span>}
                </span>
                <span className="text-sm text-muted">{ROLE_LABELS[m.role]}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-8 text-muted">Você ainda não participa de nenhuma empresa. Cadastre a sua abaixo ou peça um convite.</p>
      )}
      <section className="panel p-5">
        <h2 className="mb-4 text-lg font-bold text-rio-950">Cadastrar empresa</h2>
        <form action={createCompany} className="grid gap-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
          <label className="field">
            <span>Nome</span>
            <input className="input" name="name" required placeholder="Ex.: Reis Consultoria" />
          </label>
          <label className="field">
            <span>CNPJ (opcional)</span>
            <input className="input" name="cnpj" inputMode="numeric" />
          </label>
          <button className="btn-primary">Cadastrar</button>
        </form>
      </section>
    </main>
  );
}
