"use server";

import { revalidatePath } from "next/cache";
import { isValidCNPJ, onlyDigits } from "@/lib/br-documents";
import { done, fail, requirePermission } from "@/lib/session";
import { normalizeHex } from "@/lib/theme/theme";
import type { Role } from "@/lib/auth/permissions";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function updateCompany(companyId: string, formData: FormData) {
  const back = `/${companyId}/configuracoes/empresa`;
  const { supabase } = await requirePermission(companyId, "settings:write", back);
  const cnpj = onlyDigits(s(formData, "cnpj"));
  if (cnpj && !isValidCNPJ(cnpj)) fail(back, "CNPJ inválido.");
  const iss = s(formData, "iss_rate").replace(",", ".");
  const { error } = await supabase
    .from("companies")
    .update({
      name: s(formData, "name"),
      legal_name: s(formData, "legal_name") || null,
      cnpj: cnpj || null,
      tax_regime: s(formData, "tax_regime"),
      emits_nfse: formData.get("emits_nfse") === "on",
      emits_nfe: formData.get("emits_nfe") === "on",
      municipal_registration: s(formData, "municipal_registration") || null,
      state_registration: s(formData, "state_registration") || null,
      iss_rate: iss ? Number(iss) : null,
      city_ibge_code: onlyDigits(s(formData, "city_ibge_code")) || null,
      email: s(formData, "email") || null,
      phone: s(formData, "phone") || null,
      theme: formData.get("theme_default") === "on"
        ? {}
        : { primary: normalizeHex(s(formData, "theme_primary")), sidebar: normalizeHex(s(formData, "theme_sidebar")) },
      address: {
        street: s(formData, "street"),
        number: s(formData, "number"),
        complement: s(formData, "complement"),
        district: s(formData, "district"),
        city: s(formData, "city"),
        state: s(formData, "state").toUpperCase(),
        zip: onlyDigits(s(formData, "zip")),
      },
    })
    .eq("id", companyId);
  if (error) fail(back, "Não foi possível salvar. Confira os campos.");
  revalidatePath(`/${companyId}`, "layout");
  done(back, "Dados da empresa salvos.");
}

export async function inviteMember(companyId: string, formData: FormData) {
  const back = `/${companyId}/configuracoes/equipe`;
  const { supabase } = await requirePermission(companyId, "settings:write", back);
  const email = s(formData, "email").toLowerCase();
  const role = s(formData, "role") as Role;
  const contactId = s(formData, "contact_id") || null;
  if (!email.includes("@")) fail(back, "Informe um e-mail válido.");
  if (role === "client" && !contactId) fail(back, "Para o perfil Cliente, escolha qual cliente essa pessoa representa.");
  const { data, error } = await supabase.rpc("invite_member", {
    company: companyId,
    member_email: email,
    member_role: role,
    contact: role === "client" ? contactId : null,
  });
  if (error) fail(back, "Não foi possível convidar: " + error.message);
  done(
    back,
    data === "linked"
      ? `${email} agora tem acesso à empresa.`
      : `Convite registrado. Quando ${email} criar a conta, o acesso é liberado automaticamente.`,
  );
}

export async function removeMember(companyId: string, userId: string) {
  const back = `/${companyId}/configuracoes/equipe`;
  const { supabase } = await requirePermission(companyId, "settings:write", back);
  const { error, count } = await supabase
    .from("memberships")
    .delete({ count: "exact" })
    .eq("company_id", companyId)
    .eq("user_id", userId);
  if (error || !count) fail(back, "Não foi possível remover. O dono e o seu próprio acesso não podem ser removidos aqui.");
  done(back, "Acesso removido.");
}

export async function cancelInvite(companyId: string, inviteId: string) {
  const back = `/${companyId}/configuracoes/equipe`;
  const { supabase } = await requirePermission(companyId, "settings:write", back);
  await supabase.from("invitations").delete().eq("id", inviteId);
  done(back, "Convite cancelado.");
}
