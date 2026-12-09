import { Flash, PageHeader, type SearchParams } from "@/components/ui";
import { formatDocument } from "@/lib/br-documents";
import { getCompanyContext } from "@/lib/session";
import { notFound } from "next/navigation";
import { updateCompany } from "../actions";

export const metadata = { title: "Dados da empresa" };

const REGIMES = [
  ["mei", "MEI"],
  ["simples_nacional", "Simples Nacional"],
  ["lucro_presumido", "Lucro Presumido"],
  ["lucro_real", "Lucro Real"],
] as const;

export default async function EmpresaPage({ params, searchParams }: PageProps<"/[companyId]/configuracoes/empresa"> & { searchParams: SearchParams }) {
  const { companyId } = await params;
  const sp = await searchParams;
  const { company: c, can } = await getCompanyContext(companyId);
  if (!can("settings:write")) notFound();
  const a = c.address ?? {};
  const action = updateCompany.bind(null, companyId);

  return (
    <>
      <PageHeader title="Dados da empresa" description="Esses dados aparecem nos orçamentos e preenchem as notas fiscais." />
      <Flash sp={sp} />
      <form action={action} className="flex flex-col gap-6">
        <fieldset className="panel grid gap-4 p-5 sm:grid-cols-2">
          <legend className="px-1 font-display font-bold text-rio-950">Identificação</legend>
          <label className="field"><span>Nome fantasia</span><input className="input" name="name" defaultValue={c.name} required /></label>
          <label className="field"><span>Razão social</span><input className="input" name="legal_name" defaultValue={c.legal_name ?? ""} /></label>
          <label className="field"><span>CNPJ</span><input className="input num" name="cnpj" defaultValue={c.cnpj ? formatDocument(c.cnpj) : ""} /></label>
          <label className="field">
            <span>Regime tributário</span>
            <select className="input" name="tax_regime" defaultValue={c.tax_regime}>
              {REGIMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field"><span>E-mail</span><input className="input" name="email" type="email" defaultValue={c.email ?? ""} /></label>
          <label className="field"><span>Telefone</span><input className="input" name="phone" defaultValue={c.phone ?? ""} /></label>
        </fieldset>

        <fieldset className="panel grid gap-4 p-5 sm:grid-cols-6">
          <legend className="px-1 font-display font-bold text-rio-950">Endereço</legend>
          <label className="field sm:col-span-4"><span>Logradouro</span><input className="input" name="street" defaultValue={a.street ?? ""} /></label>
          <label className="field sm:col-span-2"><span>Número</span><input className="input" name="number" defaultValue={a.number ?? ""} /></label>
          <label className="field sm:col-span-3"><span>Complemento</span><input className="input" name="complement" defaultValue={a.complement ?? ""} /></label>
          <label className="field sm:col-span-3"><span>Bairro</span><input className="input" name="district" defaultValue={a.district ?? ""} /></label>
          <label className="field sm:col-span-3"><span>Cidade</span><input className="input" name="city" defaultValue={a.city ?? ""} /></label>
          <label className="field sm:col-span-1"><span>UF</span><input className="input uppercase" name="state" maxLength={2} defaultValue={a.state ?? ""} /></label>
          <label className="field sm:col-span-2"><span>CEP</span><input className="input num" name="zip" defaultValue={a.zip ?? ""} /></label>
        </fieldset>

        <fieldset className="panel grid gap-4 p-5 sm:grid-cols-2">
          <legend className="px-1 font-display font-bold text-rio-950">Notas fiscais</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emits_nfse" defaultChecked={c.emits_nfse} className="size-4 accent-acai-600" /> Emite NFS-e (serviços)</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emits_nfe" defaultChecked={c.emits_nfe} className="size-4 accent-acai-600" /> Emite NF-e (produtos)</label>
          <label className="field"><span>Inscrição municipal</span><input className="input" name="municipal_registration" defaultValue={c.municipal_registration ?? ""} /></label>
          <label className="field"><span>Inscrição estadual</span><input className="input" name="state_registration" defaultValue={c.state_registration ?? ""} /></label>
          <label className="field"><span>Alíquota de ISS (%)</span><input className="input num" name="iss_rate" inputMode="decimal" defaultValue={c.iss_rate ?? ""} /></label>
          <label className="field"><span>Código IBGE do município</span><input className="input num" name="city_ibge_code" placeholder="Belém: 1501402" defaultValue={c.city_ibge_code ?? ""} /></label>
        </fieldset>
        <fieldset className="panel grid gap-4 p-5 sm:grid-cols-3 sm:items-end">
          <legend className="px-1 font-display font-bold text-rio-950">Cores da marca</legend>
          <p className="text-sm text-muted sm:col-span-3">Mudam o menu e os botões só para esta empresa. O texto dos botões fica claro ou escuro automaticamente para continuar legível.</p>
          <label className="field"><span>Cor principal (botões e destaques)</span><input className="input h-11 p-1" type="color" name="theme_primary" defaultValue={c.theme?.primary ?? "#6e2c62"} /></label>
          <label className="field"><span>Cor do menu lateral</span><input className="input h-11 p-1" type="color" name="theme_sidebar" defaultValue={c.theme?.sidebar ?? "#0c2a28"} /></label>
          <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" name="theme_default" defaultChecked={!c.theme?.primary && !c.theme?.sidebar} className="size-4 accent-acai-600" /> Usar as cores padrão do app</label>
        </fieldset>
        <div><button className="btn-primary">Salvar dados</button></div>
      </form>
    </>
  );
}
