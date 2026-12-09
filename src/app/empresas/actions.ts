"use server";

import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { fail, getUser } from "@/lib/session";
import { isValidCNPJ, onlyDigits } from "@/lib/br-documents";

export async function createCompany(formData: FormData) {
  await getUser();
  const name = String(formData.get("name") ?? "").trim();
  const cnpj = onlyDigits(String(formData.get("cnpj") ?? ""));
  if (!name) fail("/empresas", "Informe o nome da empresa.");
  if (cnpj && !isValidCNPJ(cnpj)) fail("/empresas", "CNPJ inválido. Confira os números.");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("create_company", { company_name: name, company_cnpj: cnpj || null });
  if (error || !data) fail("/empresas", "Não foi possível criar a empresa.");
  redirect(`/${data}/configuracoes/empresa?ok=${encodeURIComponent("Empresa criada. Complete os dados fiscais.")}`);
}
