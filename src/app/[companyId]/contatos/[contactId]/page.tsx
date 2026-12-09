import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, PageHeader, type SearchParams } from "@/components/ui";
import { formatDocument } from "@/lib/br-documents";
import { getCompanyContext } from "@/lib/session";
import type { Contact } from "@/lib/types";
import { saveContact } from "../actions";

export const metadata = { title: "Contato" };

export default async function ContatoPage({ params, searchParams }: PageProps<"/[companyId]/contatos/[contactId]"> & { searchParams: SearchParams }) {
  const { companyId, contactId } = await params;
  const sp = await searchParams;
  const ctx = await getCompanyContext(companyId);
  if (ctx.role === "client") notFound();
  const canWrite = ctx.can("sales:write") || ctx.can("finance:write");
  const isNew = contactId === "novo";
  if (isNew && !canWrite) notFound();
  let c: Partial<Contact> = { kind: "customer", address: {} };
  if (!isNew) {
    const { data } = await ctx.supabase.from("contacts").select("*").eq("company_id", companyId).eq("id", contactId).maybeSingle();
    if (!data) notFound();
    c = data as Contact;
  }
  const a = (c.address ?? {}) as Contact["address"] & { city_ibge_code?: string };
  const next = typeof sp.next === "string" ? sp.next : "";

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/${companyId}/contatos`} className="text-acai-700 hover:underline">‹ Clientes e fornecedores</Link></p>
      <PageHeader title={isNew ? "Novo contato" : c.name!} />
      <Flash sp={sp} />
      <form action={saveContact.bind(null, companyId, isNew ? null : contactId)} className="flex max-w-4xl flex-col gap-6">
        <input type="hidden" name="next" value={next} />
        <fieldset disabled={!canWrite} className="panel grid gap-4 p-5 sm:grid-cols-3">
          <legend className="px-1 font-display font-bold text-rio-950">Identificação</legend>
          <label className="field sm:col-span-2"><span>Nome ou razão social</span><input className="input" name="name" defaultValue={c.name} required /></label>
          <label className="field">
            <span>Tipo</span>
            <select className="input" name="kind" defaultValue={c.kind}>
              <option value="customer">Cliente</option><option value="supplier">Fornecedor</option><option value="both">Cliente e fornecedor</option>
            </select>
          </label>
          <label className="field"><span>CPF ou CNPJ</span><input className="input num" name="document" defaultValue={c.document ? formatDocument(c.document) : ""} /></label>
          <label className="field"><span>E-mail</span><input className="input" type="email" name="email" defaultValue={c.email ?? ""} /></label>
          <label className="field"><span>Telefone</span><input className="input" name="phone" defaultValue={c.phone ?? ""} /></label>
          <label className="field"><span>Inscrição municipal</span><input className="input" name="municipal_registration" defaultValue={c.municipal_registration ?? ""} /></label>
          <label className="field"><span>Inscrição estadual</span><input className="input" name="state_registration" defaultValue={c.state_registration ?? ""} placeholder="Deixe vazio se isento" /></label>
        </fieldset>
        <fieldset disabled={!canWrite} className="panel grid gap-4 p-5 sm:grid-cols-6">
          <legend className="px-1 font-display font-bold text-rio-950">Endereço</legend>
          <label className="field sm:col-span-4"><span>Logradouro</span><input className="input" name="street" defaultValue={a.street ?? ""} /></label>
          <label className="field sm:col-span-2"><span>Número</span><input className="input" name="number" defaultValue={a.number ?? ""} /></label>
          <label className="field sm:col-span-2"><span>Complemento</span><input className="input" name="complement" defaultValue={a.complement ?? ""} /></label>
          <label className="field sm:col-span-2"><span>Bairro</span><input className="input" name="district" defaultValue={a.district ?? ""} /></label>
          <label className="field sm:col-span-2"><span>CEP</span><input className="input num" name="zip" defaultValue={a.zip ?? ""} /></label>
          <label className="field sm:col-span-3"><span>Cidade</span><input className="input" name="city" defaultValue={a.city ?? ""} /></label>
          <label className="field sm:col-span-1"><span>UF</span><input className="input uppercase" name="state" maxLength={2} defaultValue={a.state ?? ""} /></label>
          <label className="field sm:col-span-2"><span>Código IBGE da cidade</span><input className="input num" name="city_ibge_code" defaultValue={a.city_ibge_code ?? ""} /></label>
        </fieldset>
        <fieldset disabled={!canWrite} className="panel p-5">
          <label className="field"><span>Observações</span><textarea className="input" name="notes" rows={2} defaultValue={c.notes ?? ""} /></label>
        </fieldset>
        {canWrite && <div><button className="btn-primary">{isNew ? "Cadastrar contato" : "Salvar contato"}</button></div>}
      </form>
    </>
  );
}
