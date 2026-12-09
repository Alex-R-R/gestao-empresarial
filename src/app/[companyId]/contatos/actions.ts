"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isValidDocument, onlyDigits } from "@/lib/br-documents";
import { optStr, str } from "@/lib/forms";
import { done, fail, requirePermission } from "@/lib/session";

export async function saveContact(companyId: string, contactId: string | null, formData: FormData) {
  const back = `/${companyId}/contatos/${contactId ?? "novo"}`;
  const ctx = await requirePermission(companyId, "sales:read", back);
  if (!ctx.can("sales:write") && !ctx.can("finance:write")) fail(back, "Seu perfil não tem permissão para esta ação.");
  const doc = onlyDigits(str(formData, "document"));
  if (doc && !isValidDocument(doc)) fail(back, "CPF ou CNPJ inválido.");
  const row = {
    company_id: companyId,
    kind: ["customer", "supplier", "both"].includes(str(formData, "kind")) ? str(formData, "kind") : "customer",
    name: str(formData, "name"),
    document: doc || null,
    email: optStr(formData, "email"),
    phone: optStr(formData, "phone"),
    municipal_registration: optStr(formData, "municipal_registration"),
    state_registration: optStr(formData, "state_registration"),
    notes: optStr(formData, "notes"),
    address: {
      street: str(formData, "street"),
      number: str(formData, "number"),
      complement: str(formData, "complement"),
      district: str(formData, "district"),
      city: str(formData, "city"),
      state: str(formData, "state").toUpperCase(),
      zip: onlyDigits(str(formData, "zip")),
      city_ibge_code: onlyDigits(str(formData, "city_ibge_code")),
    },
  };
  if (!row.name) fail(back, "Informe o nome.");
  const res = contactId
    ? await ctx.supabase.from("contacts").update(row).eq("id", contactId).select("id").single()
    : await ctx.supabase.from("contacts").insert(row).select("id").single();
  if (res.error) fail(back, "Não foi possível salvar: " + res.error.message);
  revalidatePath(`/${companyId}/contatos`);
  const next = str(formData, "next");
  if (next.startsWith(`/${companyId}/`)) redirect(`${next}${next.includes("?") ? "&" : "?"}contato=${res.data.id}`);
  if (!contactId) redirect(`/${companyId}/contatos?ok=${encodeURIComponent("Contato cadastrado.")}`);
  done(back, "Contato salvo.");
}
