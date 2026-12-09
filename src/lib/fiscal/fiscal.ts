import { onlyDigits } from "@/lib/br-documents";
import type { Address, Company, Contact, Product, Sale, SaleItem } from "@/lib/types";

/**
 * Preparação dos dados das notas fiscais (fase 1). Monta o conteúdo da NFS-e (padrão nacional)
 * e da NF-e (modelo 55) e lista o que falta para emitir. Nenhuma comunicação com prefeitura ou SEFAZ.
 */

export type FiscalItem = SaleItem & { product: Product | null };

export type NFSePayload = {
  tipo: "NFS-e";
  competencia: string;
  prestador: { cnpj: string; inscricaoMunicipal: string | null; razaoSocial: string; codigoMunicipio: string | null; regimeTributario: string };
  tomador: { documento: string | null; nome: string; email: string | null; endereco: Address };
  servico: { codigoServico: string | null; discriminacao: string; codigoMunicipioPrestacao: string | null };
  valores: { valorServicos: number; desconto: number; aliquotaIss: number | null; valorIss: number; valorLiquido: number };
};

export type NFeItem = {
  numero: number; codigo: string; descricao: string; ncm: string | null; cfop: string | null; cest: string | null; origem: string;
  unidade: string; quantidade: number; valorUnitario: number; valorBruto: number; desconto: number;
};

export type NFePayload = {
  tipo: "NF-e";
  naturezaOperacao: string;
  dataEmissao: string;
  emitente: { cnpj: string; inscricaoEstadual: string | null; razaoSocial: string; crt: 1 | 3; endereco: Address; codigoMunicipio: string | null };
  destinatario: { documento: string | null; nome: string; inscricaoEstadual: string | null; indicadorIE: 1 | 2 | 9; email: string | null; endereco: Address };
  itens: NFeItem[];
  totais: { produtos: number; desconto: number; total: number };
};

export type Draft<T> = { payload: T; errors: string[] };

/** Distribui `total` proporcionalmente aos pesos, somando exatamente `total` (maiores restos). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest-- <= 0) break;
    out[i]++;
  }
  return out.map((v, i) => Math.min(v, weights[i]));
}

/** Valor bruto do item (quantidade × unitário), antes de descontos: o que a NF-e exige em vProd. */
const grossCents = (i: FiscalItem) => Math.round(Number(i.quantity) * Number(i.unit_price_cents));

export const isServiceItem = (i: FiscalItem) => !i.product || i.product.kind === "service";

function companyErrors(c: Company): string[] {
  const e: string[] = [];
  if (!c.cnpj) e.push("Empresa: CNPJ obrigatório.");
  if (!c.legal_name) e.push("Empresa: razão social obrigatória.");
  if (!c.city_ibge_code) e.push("Empresa: código IBGE do município obrigatório.");
  return e;
}

function addressErrors(who: string, a: Address | undefined): string[] {
  const e: string[] = [];
  if (!a?.street || !a.number) e.push(`${who}: logradouro e número obrigatórios.`);
  if (!a?.city || !a.state) e.push(`${who}: cidade e UF obrigatórias.`);
  if (onlyDigits(a?.zip ?? "").length !== 8) e.push(`${who}: CEP obrigatório.`);
  return e;
}

/** Monta a NFS-e com os itens de serviço da venda. `saleDiscountShare` é a parte do desconto geral que cabe a esses itens. */
export function buildNFSe(company: Company, customer: Contact, sale: Sale, items: FiscalItem[], saleDiscountShare?: number): Draft<NFSePayload> {
  const errors = companyErrors(company);
  if (!company.municipal_registration) errors.push("Empresa: inscrição municipal obrigatória.");
  if (company.iss_rate == null) errors.push("Empresa: alíquota de ISS obrigatória.");
  if (!customer.document) errors.push("Cliente: CPF ou CNPJ obrigatório.");
  const codes = new Set<string>();
  for (const i of items) {
    const code = i.product?.service_code;
    if (!code) errors.push(`${i.description}: código do serviço (LC 116) obrigatório.`);
    else codes.add(code);
  }
  if (codes.size > 1) errors.push("Serviços com códigos diferentes precisam de notas separadas.");

  const valorServicos = items.reduce((s, i) => s + grossCents(i), 0);
  const itemDiscounts = items.reduce((s, i) => s + (grossCents(i) - Number(i.total_cents)), 0);
  const desconto = Math.min(valorServicos, itemDiscounts + (saleDiscountShare ?? sale.discount_cents));
  const aliquota = company.iss_rate == null ? null : Number(company.iss_rate);
  const valorIss = aliquota == null ? 0 : Math.round(((valorServicos - desconto) * aliquota) / 100);

  return {
    errors,
    payload: {
      tipo: "NFS-e",
      competencia: sale.issue_date,
      prestador: {
        cnpj: company.cnpj ?? "",
        inscricaoMunicipal: company.municipal_registration,
        razaoSocial: company.legal_name ?? company.name,
        codigoMunicipio: company.city_ibge_code,
        regimeTributario: company.tax_regime,
      },
      tomador: { documento: customer.document, nome: customer.name, email: customer.email, endereco: customer.address ?? {} },
      servico: {
        codigoServico: [...codes][0] ?? null,
        discriminacao: items.map((i) => `${Number(i.quantity).toLocaleString("pt-BR")} x ${i.description}`).join("\n"),
        codigoMunicipioPrestacao: company.city_ibge_code,
      },
      valores: { valorServicos, desconto, aliquotaIss: aliquota, valorIss, valorLiquido: valorServicos - desconto },
    },
  };
}

/** Monta a NF-e com os itens de produto da venda, rateando o desconto geral entre eles. */
export function buildNFe(company: Company, customer: Contact, sale: Sale, items: FiscalItem[], saleDiscountShare?: number): Draft<NFePayload> {
  const errors = companyErrors(company);
  if (!company.state_registration) errors.push("Empresa: inscrição estadual obrigatória.");
  errors.push(...addressErrors("Empresa", company.address));
  if (!customer.document) errors.push("Cliente: CPF ou CNPJ obrigatório.");
  errors.push(...addressErrors("Cliente", customer.address));

  const interstate = !!customer.address?.state && !!company.address?.state && customer.address.state !== company.address.state;
  const bruto = items.map(grossCents);
  const share = allocate(saleDiscountShare ?? sale.discount_cents, items.map((i) => Number(i.total_cents)));

  const itens: NFeItem[] = items.map((i, idx) => {
    const p = i.product!;
    if (!/^\d{8}$/.test(p.ncm ?? "")) errors.push(`${p.name}: NCM obrigatório.`);
    if (!/^\d{4}$/.test(p.cfop ?? "")) errors.push(`${p.name}: CFOP obrigatório.`);
    const cfop = p.cfop && interstate && p.cfop.startsWith("5") ? "6" + p.cfop.slice(1) : p.cfop;
    return {
      numero: idx + 1,
      codigo: p.sku ?? p.id.slice(0, 8),
      descricao: i.description,
      ncm: p.ncm,
      cfop,
      cest: p.cest,
      origem: p.origin ?? "0",
      unidade: p.unit,
      quantidade: Number(i.quantity),
      valorUnitario: Number(i.unit_price_cents),
      valorBruto: bruto[idx],
      desconto: bruto[idx] - Number(i.total_cents) + share[idx],
    };
  });
  const produtos = bruto.reduce((a, b) => a + b, 0);
  const desconto = itens.reduce((a, i) => a + i.desconto, 0);
  const doc = onlyDigits(customer.document ?? "");

  return {
    errors,
    payload: {
      tipo: "NF-e",
      naturezaOperacao: "Venda de mercadoria",
      dataEmissao: sale.issue_date,
      emitente: {
        cnpj: company.cnpj ?? "",
        inscricaoEstadual: company.state_registration,
        razaoSocial: company.legal_name ?? company.name,
        crt: company.tax_regime === "simples_nacional" || company.tax_regime === "mei" ? 1 : 3,
        endereco: company.address ?? {},
        codigoMunicipio: company.city_ibge_code,
      },
      destinatario: {
        documento: customer.document,
        nome: customer.name,
        inscricaoEstadual: customer.state_registration,
        indicadorIE: customer.state_registration ? 1 : doc.length === 14 ? 2 : 9,
        email: customer.email,
        endereco: customer.address ?? {},
      },
      itens,
      totais: { produtos, desconto, total: produtos - desconto },
    },
  };
}

export type InvoiceDraft = { type: "nfse"; payload: NFSePayload; errors: string[] } | { type: "nfe"; payload: NFePayload; errors: string[] };

/** Rascunhos para os tipos de nota que a empresa emite, conforme os itens da venda. */
export function buildInvoiceDrafts(company: Company, customer: Contact, sale: Sale, items: FiscalItem[]): InvoiceDraft[] {
  const share = allocate(sale.discount_cents, items.map((i) => Number(i.total_cents)));
  const services = items.filter(isServiceItem);
  const goods = items.filter((i) => !isServiceItem(i));
  const sumShare = (subset: FiscalItem[]) => subset.reduce((s, i) => s + share[items.indexOf(i)], 0);
  const drafts: InvoiceDraft[] = [];
  if (company.emits_nfse && services.length) drafts.push({ type: "nfse", ...buildNFSe(company, customer, sale, services, sumShare(services)) });
  if (company.emits_nfe && goods.length) drafts.push({ type: "nfe", ...buildNFe(company, customer, sale, goods, sumShare(goods)) });
  return drafts;
}
