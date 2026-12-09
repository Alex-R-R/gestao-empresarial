import { describe, expect, it } from "vitest";
import type { Company, Contact, Product, Sale, SaleItem } from "@/lib/types";
import { buildInvoiceDrafts, buildNFe, buildNFSe, type FiscalItem } from "./fiscal";

const company: Company = {
  id: "c1", name: "Retratus", legal_name: "Retratus Belém LTDA", cnpj: "11222333000181", tax_regime: "simples_nacional",
  emits_nfse: true, emits_nfe: true, municipal_registration: "12345", state_registration: "151234567", iss_rate: 5,
  city_ibge_code: "1501402", email: null, phone: null,
  address: { street: "Av. Nazaré", number: "100", district: "Nazaré", city: "Belém", state: "PA", zip: "66035000" },
};
const customer: Contact = {
  id: "k1", company_id: "c1", kind: "customer", name: "Maria Souza", document: "52998224725", email: "m@x.com", phone: null,
  municipal_registration: null, state_registration: null, notes: null,
  address: { street: "Rua A", number: "1", district: "Centro", city: "Belém", state: "PA", zip: "66000000", city_ibge_code: "1501402" },
};
const sale: Sale = {
  id: "s1", company_id: "c1", number: 7, contact_id: "k1", status: "order", issue_date: "2026-12-09", valid_until: null,
  discount_cents: 1000, total_cents: 0, payment_terms: null, notes: null,
};
const product = (o: Partial<Product>): Product => ({
  id: "p", kind: "product", sku: "Q1", name: "Quadro 30x40", unit: "UN", price_cents: 10000, cost_cents: 0, ncm: "44140000",
  cfop: "5102", cest: null, origin: "0", service_code: null, track_stock: true, min_stock: 0, archived: false, ...o,
});
const item = (p: Product | null, qty: number, price: number, total: number): FiscalItem => ({
  id: Math.random().toString(), sale_id: "s1", product_id: p?.id ?? null, description: p?.name ?? "Avulso", quantity: qty,
  unit_price_cents: price, discount_cents: 0, total_cents: total, position: 0, product: p,
} as SaleItem & { product: Product | null });

const ensaio = product({ id: "e", kind: "service", name: "Ensaio fotográfico", ncm: null, cfop: null, service_code: "13.03", track_stock: false });
const quadro = product({ id: "q" });

describe("buildNFSe", () => {
  it("monta a nota de serviço sem erros quando os dados estão completos", () => {
    const r = buildNFSe(company, customer, { ...sale, discount_cents: 0 }, [item(ensaio, 1, 50000, 50000)]);
    expect(r.errors).toEqual([]);
    expect(r.payload.servico.codigoServico).toBe("13.03");
    expect(r.payload.valores).toMatchObject({ valorServicos: 50000, desconto: 0, aliquotaIss: 5, valorIss: 2500 });
    expect(r.payload.tomador.documento).toBe("52998224725");
  });
  it("aponta campos faltando", () => {
    const r = buildNFSe({ ...company, municipal_registration: null, iss_rate: null }, { ...customer, document: null }, sale, [item({ ...ensaio, service_code: null }, 1, 100, 100)]);
    expect(r.errors).toContain("Empresa: inscrição municipal obrigatória.");
    expect(r.errors).toContain("Empresa: alíquota de ISS obrigatória.");
    expect(r.errors).toContain("Cliente: CPF ou CNPJ obrigatório.");
    expect(r.errors).toContain("Ensaio fotográfico: código do serviço (LC 116) obrigatório.");
  });
  it("não aceita códigos de serviço diferentes na mesma nota", () => {
    const r = buildNFSe(company, customer, sale, [item(ensaio, 1, 100, 100), item({ ...ensaio, id: "x", service_code: "17.01" }, 1, 100, 100)]);
    expect(r.errors).toContain("Serviços com códigos diferentes precisam de notas separadas.");
  });
});

describe("buildNFe", () => {
  it("monta a NF-e com rateio do desconto geral entre os itens", () => {
    const r = buildNFe(company, customer, sale, [item(quadro, 2, 10000, 20000), item({ ...quadro, id: "q2", name: "Moldura" }, 1, 10000, 10000)]);
    expect(r.errors).toEqual([]);
    expect(r.payload.itens.map((i) => i.desconto)).toEqual([667, 333]);
    expect(r.payload.totais).toEqual({ produtos: 30000, desconto: 1000, total: 29000 });
    expect(r.payload.itens[0]).toMatchObject({ ncm: "44140000", cfop: "5102", quantidade: 2, valorUnitario: 10000 });
  });
  it("troca CFOP 5xxx por 6xxx para cliente de outro estado", () => {
    const r = buildNFe(company, { ...customer, address: { ...customer.address, state: "SP" } }, sale, [item(quadro, 1, 100, 100)]);
    expect(r.payload.itens[0].cfop).toBe("6102");
  });
  it("produto sem NCM e empresa sem IE geram erros", () => {
    const r = buildNFe({ ...company, state_registration: null }, customer, sale, [item({ ...quadro, ncm: null }, 1, 100, 100)]);
    expect(r.errors).toContain("Quadro 30x40: NCM obrigatório.");
    expect(r.errors).toContain("Empresa: inscrição estadual obrigatória.");
  });
});

describe("descontos por item", () => {
  it("NF-e usa valor bruto = quantidade x unitário e soma o desconto do item", () => {
    const it1 = { ...item(quadro, 2, 10000, 19000), discount_cents: 1000 };
    const r = buildNFe(company, customer, { ...sale, discount_cents: 0 }, [it1]);
    expect(r.payload.itens[0]).toMatchObject({ valorBruto: 20000, desconto: 1000 });
    expect(r.payload.totais).toEqual({ produtos: 20000, desconto: 1000, total: 19000 });
  });
  it("NFS-e usa valor bruto e desconto do item", () => {
    const it1 = { ...item(ensaio, 1, 50000, 45000), discount_cents: 5000 };
    const r = buildNFSe(company, customer, { ...sale, discount_cents: 0 }, [it1]);
    expect(r.payload.valores).toMatchObject({ valorServicos: 50000, desconto: 5000, valorLiquido: 45000, valorIss: 2250 });
  });
});

describe("buildInvoiceDrafts", () => {
  it("venda mista gera NFS-e e NF-e quando a empresa emite as duas", () => {
    const d = buildInvoiceDrafts(company, customer, sale, [item(quadro, 1, 100, 100), item(ensaio, 1, 100, 100)]);
    expect(d.map((x) => x.type)).toEqual(["nfse", "nfe"]);
  });
  it("empresa sem NF-e não gera NF-e e avisa", () => {
    const d = buildInvoiceDrafts({ ...company, emits_nfe: false }, customer, sale, [item(quadro, 1, 100, 100)]);
    expect(d.map((x) => x.type)).toEqual([]);
  });
  it("item avulso conta como serviço", () => {
    const d = buildInvoiceDrafts({ ...company, emits_nfe: false }, customer, sale, [item(null, 1, 100, 100)]);
    expect(d.map((x) => x.type)).toEqual(["nfse"]);
  });
});
