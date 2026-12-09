import { centsInput } from "@/lib/forms";
import type { Product } from "@/lib/types";

export function ProductForm({ action, product, canWrite }: { action: (f: FormData) => Promise<void>; product?: Product; canWrite: boolean }) {
  const p = product;
  return (
    <form action={action} className="panel grid gap-4 p-5 sm:grid-cols-4">
      <fieldset disabled={!canWrite} className="contents">
        <label className="field sm:col-span-1">
          <span>Tipo</span>
          <select className="input" name="kind" defaultValue={p?.kind ?? "product"}>
            <option value="product">Produto</option>
            <option value="service">Serviço</option>
          </select>
        </label>
        <label className="field sm:col-span-2"><span>Nome</span><input className="input" name="name" defaultValue={p?.name} required /></label>
        <label className="field"><span>Código (SKU)</span><input className="input" name="sku" defaultValue={p?.sku ?? ""} /></label>
        <label className="field"><span>Preço de venda (R$)</span><input className="input num" name="price" defaultValue={centsInput(p?.price_cents ?? 0)} /></label>
        <label className="field"><span>Custo (R$)</span><input className="input num" name="cost" defaultValue={centsInput(p?.cost_cents ?? 0)} /></label>
        <label className="field"><span>Unidade</span><input className="input uppercase" name="unit" defaultValue={p?.unit ?? "UN"} maxLength={6} /></label>
        <label className="field"><span>Estoque mínimo</span><input className="input num" name="min_stock" defaultValue={p?.min_stock ?? 0} /></label>

        <p className="text-sm font-semibold text-rio-950 sm:col-span-4">Dados fiscais de produto (NF-e)</p>
        <label className="field"><span>NCM</span><input className="input num" name="ncm" defaultValue={p?.ncm ?? ""} placeholder="8 dígitos" /></label>
        <label className="field"><span>CFOP padrão</span><input className="input num" name="cfop" defaultValue={p?.cfop ?? "5102"} /></label>
        <label className="field"><span>CEST</span><input className="input num" name="cest" defaultValue={p?.cest ?? ""} /></label>
        <label className="field">
          <span>Origem</span>
          <select className="input" name="origin" defaultValue={p?.origin ?? "0"}>
            <option value="0">0 · Nacional</option>
            <option value="1">1 · Importação direta</option>
            <option value="2">2 · Importado no mercado interno</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="track_stock" defaultChecked={p?.track_stock ?? true} className="size-4 accent-acai-600" /> Controlar estoque deste produto
        </label>
        {!p && <label className="field"><span>Estoque inicial</span><input className="input num" name="initial_stock" placeholder="0" /></label>}

        <p className="text-sm font-semibold text-rio-950 sm:col-span-4">Dados fiscais de serviço (NFS-e)</p>
        <label className="field"><span>Código do serviço (LC 116)</span><input className="input num" name="service_code" defaultValue={p?.service_code ?? ""} placeholder="Ex.: 17.01" /></label>
        {p && <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="archived" defaultChecked={p.archived} className="size-4 accent-acai-600" /> Arquivado (não aparece em novas vendas)</label>}
        {canWrite && <div className="sm:col-span-4"><button className="btn-primary">{p ? "Salvar item" : "Cadastrar item"}</button></div>}
      </fieldset>
    </form>
  );
}
