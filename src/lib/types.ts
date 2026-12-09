export type Company = {
  id: string;
  name: string;
  legal_name: string | null;
  cnpj: string | null;
  tax_regime: "mei" | "simples_nacional" | "lucro_presumido" | "lucro_real";
  emits_nfse: boolean;
  emits_nfe: boolean;
  municipal_registration: string | null;
  state_registration: string | null;
  iss_rate: number | null;
  city_ibge_code: string | null;
  address: Address;
  email: string | null;
  phone: string | null;
  theme?: { primary?: string | null; sidebar?: string | null } | null;
};

export type Address = {
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  city?: string;
  state?: string;
  zip?: string;
  city_ibge_code?: string;
};

export type Contact = {
  id: string;
  company_id: string;
  kind: "customer" | "supplier" | "both";
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  municipal_registration: string | null;
  state_registration: string | null;
  address: Address;
  notes: string | null;
};

export type EntryKind = "receivable" | "payable";

export type FinancialEntry = {
  id: string;
  company_id: string;
  kind: EntryKind;
  description: string;
  contact_id: string | null;
  category_id: string | null;
  bank_account_id: string | null;
  amount_cents: number;
  due_date: string;
  competence_date: string;
  paid_cents: number;
  paid_at: string | null;
  sale_id: string | null;
  installment: number;
  installments: number;
  notes: string | null;
};

export type BankAccount = {
  id: string;
  name: string;
  bank_code: string | null;
  agency: string | null;
  account_number: string | null;
  initial_balance_cents: number;
  initial_balance_date: string;
  archived: boolean;
};

export type DreGroup =
  | "receita_bruta"
  | "deducoes"
  | "custos"
  | "despesas_operacionais"
  | "receitas_financeiras"
  | "despesas_financeiras"
  | "impostos_lucro";

export type Category = { id: string; kind: "income" | "expense"; name: string; dre_group: DreGroup; archived: boolean };

export type Product = {
  id: string;
  kind: "product" | "service";
  sku: string | null;
  name: string;
  unit: string;
  price_cents: number;
  cost_cents: number;
  ncm: string | null;
  cfop: string | null;
  cest: string | null;
  origin: string | null;
  service_code: string | null;
  track_stock: boolean;
  min_stock: number;
  archived: boolean;
};

export type SaleStatus = "quote" | "order" | "done" | "cancelled";

export type Sale = {
  id: string;
  company_id: string;
  number: number;
  contact_id: string;
  status: SaleStatus;
  issue_date: string;
  valid_until: string | null;
  discount_cents: number;
  total_cents: number;
  payment_terms: string | null;
  notes: string | null;
};

export type SaleItem = {
  id: string;
  sale_id: string;
  product_id: string | null;
  description: string;
  quantity: number;
  unit_price_cents: number;
  discount_cents: number;
  total_cents: number;
  position: number;
};
