import Link from "next/link";
import type { CompanyContext } from "@/lib/session";
import type { BankAccount, Category, Contact } from "@/lib/types";
import { addMonthsISO } from "@/lib/dates";

export async function loadLookups(ctx: CompanyContext) {
  const { supabase, company } = ctx;
  const [contacts, categories, accounts] = await Promise.all([
    supabase.from("contacts").select("id, name, kind").eq("company_id", company.id).order("name"),
    supabase.from("categories").select("*").eq("company_id", company.id).eq("archived", false).order("name"),
    supabase.from("bank_accounts").select("*").eq("company_id", company.id).eq("archived", false).order("name"),
  ]);
  return {
    contacts: (contacts.data ?? []) as Pick<Contact, "id" | "name" | "kind">[],
    categories: (categories.data ?? []) as Category[],
    accounts: (accounts.data ?? []) as BankAccount[],
  };
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} de ${y}`;
}

/** Navegação ← mês → preservando os outros filtros. */
export function MonthNav({ month, hrefFor }: { month: string; hrefFor: (ym: string) => string }) {
  const prev = addMonthsISO(month + "-01", -1).slice(0, 7);
  const next = addMonthsISO(month + "-01", 1).slice(0, 7);
  return (
    <div className="flex items-center gap-1">
      <Link href={hrefFor(prev)} className="btn-secondary px-3" aria-label="Mês anterior">‹</Link>
      <span className="min-w-40 text-center font-medium capitalize">{monthLabel(month)}</span>
      <Link href={hrefFor(next)} className="btn-secondary px-3" aria-label="Próximo mês">›</Link>
    </div>
  );
}

export function CategorySelect({ categories, kind, defaultValue }: { categories: Category[]; kind: "income" | "expense"; defaultValue?: string | null }) {
  return (
    <select className="input" name="category_id" defaultValue={defaultValue ?? ""}>
      <option value="">Sem categoria</option>
      {categories.filter((c) => c.kind === kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}

export function AccountSelect({ accounts, defaultValue, required }: { accounts: BankAccount[]; defaultValue?: string | null; required?: boolean }) {
  return (
    <select className="input" name="bank_account_id" defaultValue={defaultValue ?? accounts[0]?.id ?? ""} required={required}>
      {!required && <option value="">—</option>}
      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}

export function ContactSelect({ contacts, defaultValue, label }: { contacts: Pick<Contact, "id" | "name">[]; defaultValue?: string | null; label: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select className="input" name="contact_id" defaultValue={defaultValue ?? ""}>
        <option value="">—</option>
        {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}
