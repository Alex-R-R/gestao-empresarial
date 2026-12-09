"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addMonthsISO, todayISO } from "@/lib/dates";
import { bool, cents, int, isISODate, optStr, str } from "@/lib/forms";
import { splitCents } from "@/lib/money";
import { decodeOFX, parseOFX } from "@/lib/ofx/parse";
import { done, fail, requirePermission } from "@/lib/session";

const listPath = (companyId: string, kind: string) =>
  `/${companyId}/financeiro/${kind === "receivable" ? "receber" : "pagar"}`;

export async function createEntries(companyId: string, formData: FormData) {
  const kind = str(formData, "kind") === "payable" ? "payable" : "receivable";
  const back = `/${companyId}/financeiro/novo?tipo=${kind === "payable" ? "pagar" : "receber"}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const total = cents(formData, "amount");
  const due = str(formData, "due_date");
  const n = Math.min(Math.max(int(formData, "installments", 1), 1), 120);
  const description = str(formData, "description");
  if (!description) fail(back, "Informe a descrição.");
  if (!total || total <= 0) fail(back, "Informe um valor maior que zero.");
  if (!isISODate(due)) fail(back, "Informe a data de vencimento.");
  const competence = isISODate(str(formData, "competence_date")) ? str(formData, "competence_date") : due;
  const paidNow = bool(formData, "paid");
  const accountId = optStr(formData, "bank_account_id");
  if (paidNow && !accountId) fail(back, "Escolha a conta bancária do pagamento.");

  const rows = splitCents(total, n).map((amount, i) => ({
    company_id: companyId,
    kind,
    description: n > 1 ? `${description} (${i + 1}/${n})` : description,
    contact_id: optStr(formData, "contact_id"),
    category_id: optStr(formData, "category_id"),
    bank_account_id: accountId,
    amount_cents: amount,
    due_date: addMonthsISO(due, i),
    competence_date: addMonthsISO(competence, i),
    installment: i + 1,
    installments: n,
    notes: optStr(formData, "notes"),
    ...(paidNow && i === 0 ? { paid_cents: amount, paid_at: due } : {}),
  }));
  const { error } = await supabase.from("financial_entries").insert(rows);
  if (error) fail(back, "Não foi possível salvar: " + error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(listPath(companyId, kind), n > 1 ? `${n} parcelas lançadas.` : "Lançamento salvo.");
}

export async function updateEntry(companyId: string, entryId: string, formData: FormData) {
  const back = `/${companyId}/financeiro/titulo/${entryId}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const amount = cents(formData, "amount");
  if (!amount || amount <= 0) fail(back, "Informe um valor maior que zero.");
  const { error } = await supabase
    .from("financial_entries")
    .update({
      description: str(formData, "description"),
      contact_id: optStr(formData, "contact_id"),
      category_id: optStr(formData, "category_id"),
      amount_cents: amount,
      due_date: str(formData, "due_date"),
      competence_date: str(formData, "competence_date"),
      notes: optStr(formData, "notes"),
    })
    .eq("id", entryId)
    .eq("company_id", companyId);
  if (error) fail(back, "Não foi possível salvar: " + error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Alterações salvas.");
}

/** Registra pagamento/recebimento (total ou parcial). */
export async function payEntry(companyId: string, entryId: string, formData: FormData) {
  const back = `/${companyId}/financeiro/titulo/${entryId}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const { data: e } = await supabase.from("financial_entries").select("amount_cents, paid_cents").eq("id", entryId).single();
  if (!e) fail(back, "Lançamento não encontrado.");
  const value = cents(formData, "paid_amount") ?? e.amount_cents - e.paid_cents;
  const date = str(formData, "paid_at") || todayISO();
  const account = optStr(formData, "bank_account_id");
  if (value <= 0 || e.paid_cents + value > e.amount_cents) fail(back, "O valor pago não pode passar do valor em aberto.");
  if (!account) fail(back, "Escolha a conta bancária.");
  const { error } = await supabase
    .from("financial_entries")
    .update({ paid_cents: e.paid_cents + value, paid_at: date, bank_account_id: account })
    .eq("id", entryId);
  if (error) fail(back, "Não foi possível registrar: " + error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Pagamento registrado.");
}

export async function unpayEntry(companyId: string, entryId: string) {
  const back = `/${companyId}/financeiro/titulo/${entryId}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  await supabase.from("bank_transactions").update({ entry_id: null }).eq("entry_id", entryId);
  const { error } = await supabase.from("financial_entries").update({ paid_cents: 0, paid_at: null }).eq("id", entryId);
  if (error) fail(back, "Não foi possível estornar.");
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Pagamento estornado.");
}

export async function deleteEntry(companyId: string, entryId: string, kind: string) {
  const back = `/${companyId}/financeiro/titulo/${entryId}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const { error } = await supabase.from("financial_entries").delete().eq("id", entryId);
  if (error) fail(back, "Não foi possível excluir.");
  revalidatePath(`/${companyId}`, "layout");
  done(listPath(companyId, kind), "Lançamento excluído.");
}

export async function saveBankAccount(companyId: string, accountId: string | null, formData: FormData) {
  const back = `/${companyId}/financeiro/contas`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const row = {
    company_id: companyId,
    name: str(formData, "name"),
    bank_code: optStr(formData, "bank_code"),
    agency: optStr(formData, "agency"),
    account_number: optStr(formData, "account_number"),
    initial_balance_cents: cents(formData, "initial_balance") ?? 0,
    initial_balance_date: str(formData, "initial_balance_date") || todayISO(),
    archived: bool(formData, "archived"),
  };
  if (!row.name) fail(back, "Informe o nome da conta.");
  const { error } = accountId
    ? await supabase.from("bank_accounts").update(row).eq("id", accountId)
    : await supabase.from("bank_accounts").insert(row);
  if (error) fail(back, "Não foi possível salvar: " + error.message);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Conta salva.");
}

export async function saveCategory(companyId: string, formData: FormData) {
  const back = `/${companyId}/financeiro/categorias`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const id = optStr(formData, "id");
  const row = {
    company_id: companyId,
    kind: str(formData, "kind") === "income" ? "income" : "expense",
    name: str(formData, "name"),
    dre_group: str(formData, "dre_group"),
    archived: bool(formData, "archived"),
  };
  if (!row.name) fail(back, "Informe o nome da categoria.");
  const { error } = id
    ? await supabase.from("categories").update(row).eq("id", id)
    : await supabase.from("categories").insert(row);
  if (error) fail(back, error.code === "23505" ? "Já existe uma categoria com esse nome." : "Não foi possível salvar.");
  done(back, "Categoria salva.");
}

export async function importOFX(companyId: string, formData: FormData) {
  const back = `/${companyId}/financeiro/conciliacao`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const accountId = str(formData, "bank_account_id");
  const file = formData.get("file");
  if (!accountId) fail(back, "Escolha a conta bancária do extrato.");
  if (!(file instanceof File) || file.size === 0) fail(back, "Escolha o arquivo .ofx do extrato.");
  if (file.size > 4_000_000) fail(back, "Arquivo muito grande (máximo 4 MB).");
  let parsed;
  try {
    parsed = parseOFX(decodeOFX(new Uint8Array(await file.arrayBuffer())));
  } catch {
    fail(back, "Não consegui ler o arquivo. Exporte o extrato no formato OFX (Money) no site do banco.");
  }
  if (parsed.transactions.length === 0) fail(back, "O extrato não tem lançamentos no período.");
  const rows = parsed.transactions.map((t) => ({
    company_id: companyId,
    bank_account_id: accountId,
    fitid: t.fitid,
    posted_at: t.postedAt,
    amount_cents: t.amountCents,
    memo: t.memo,
  }));
  const { data, error } = await supabase
    .from("bank_transactions")
    .upsert(rows, { onConflict: "bank_account_id,fitid", ignoreDuplicates: true })
    .select("id");
  if (error) fail(back, "Não foi possível importar: " + error.message);
  const novos = data?.length ?? 0;
  const repetidos = rows.length - novos;
  redirect(
    `${back}?conta=${accountId}&ok=${encodeURIComponent(
      `${novos} lançamentos importados` + (repetidos ? `, ${repetidos} já estavam importados e foram ignorados.` : "."),
    )}`,
  );
}

/** Confirma que a transação do extrato quita o título. */
export async function reconcile(companyId: string, txId: string, entryId: string, accountQuery: string) {
  const back = `/${companyId}/financeiro/conciliacao?conta=${accountQuery}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const [{ data: tx }, { data: e }] = await Promise.all([
    supabase.from("bank_transactions").select("*").eq("id", txId).single(),
    supabase.from("financial_entries").select("amount_cents, paid_cents").eq("id", entryId).single(),
  ]);
  if (!tx || !e) fail(back, "Lançamento não encontrado.");
  const value = Math.abs(tx.amount_cents);
  if (e.paid_cents + value > e.amount_cents) fail(back, "O valor do extrato é maior que o saldo em aberto do título.");
  await supabase
    .from("financial_entries")
    .update({ paid_cents: e.paid_cents + value, paid_at: tx.posted_at, bank_account_id: tx.bank_account_id })
    .eq("id", entryId);
  await supabase.from("bank_transactions").update({ entry_id: entryId }).eq("id", txId);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Conciliado.");
}

/** Cria um título já pago a partir de uma transação sem correspondente (ex.: tarifa). */
export async function createFromTransaction(companyId: string, txId: string, accountQuery: string, formData: FormData) {
  const back = `/${companyId}/financeiro/conciliacao?conta=${accountQuery}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  const { data: tx } = await supabase.from("bank_transactions").select("*").eq("id", txId).single();
  if (!tx) fail(back, "Lançamento não encontrado.");
  const value = Math.abs(tx.amount_cents);
  const { data: entry, error } = await supabase
    .from("financial_entries")
    .insert({
      company_id: companyId,
      kind: tx.amount_cents > 0 ? "receivable" : "payable",
      description: str(formData, "description") || tx.memo || "Lançamento do extrato",
      category_id: optStr(formData, "category_id"),
      bank_account_id: tx.bank_account_id,
      amount_cents: value,
      paid_cents: value,
      due_date: tx.posted_at,
      competence_date: tx.posted_at,
      paid_at: tx.posted_at,
    })
    .select("id")
    .single();
  if (error || !entry) fail(back, "Não foi possível criar o lançamento.");
  await supabase.from("bank_transactions").update({ entry_id: entry.id }).eq("id", txId);
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Lançamento criado e conciliado.");
}

export async function ignoreTransaction(companyId: string, txId: string, accountQuery: string) {
  const back = `/${companyId}/financeiro/conciliacao?conta=${accountQuery}`;
  const { supabase } = await requirePermission(companyId, "finance:write", back);
  await supabase.from("bank_transactions").update({ ignored: true }).eq("id", txId);
  done(back, "Transação ignorada.");
}

export async function reconcileFromForm(companyId: string, txId: string, accountQuery: string, formData: FormData) {
  const entryId = str(formData, "entry_id");
  if (!entryId) fail(`/${companyId}/financeiro/conciliacao?conta=${accountQuery}`, "Escolha o lançamento correspondente.");
  return reconcile(companyId, txId, entryId, accountQuery);
}
