import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { can, type Action, type Role } from "@/lib/auth/permissions";
import type { Company } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getUser = cache(async () => {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/entrar");
  return { id: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? "" };
});

export type CompanyContext = {
  supabase: Awaited<ReturnType<typeof createServerSupabase>>;
  user: { id: string; email: string };
  company: Company;
  role: Role;
  contactId: string | null;
  can: (action: Action) => boolean;
};

/** Empresa ativa da rota + perfil do usuário nela. 404 se o usuário não for membro. */
export const getCompanyContext = cache(async (companyId: string): Promise<CompanyContext> => {
  if (!UUID.test(companyId)) notFound();
  const user = await getUser();
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("memberships")
    .select("role, contact_id, company:companies(*)")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data?.company) notFound();
  const role = data.role as Role;
  return {
    supabase,
    user,
    company: data.company as unknown as Company,
    role,
    contactId: data.contact_id,
    can: (action) => can(role, action),
  };
});

/** Para server actions: garante a permissão ou volta com mensagem de erro. */
export async function requirePermission(companyId: string, action: Action, backTo: string) {
  const ctx = await getCompanyContext(companyId);
  if (!ctx.can(action)) fail(backTo, "Seu perfil não tem permissão para esta ação.");
  return ctx;
}

/** Redireciona de volta com uma mensagem de erro exibida pelo componente <Flash>. */
export function fail(path: string, message: string): never {
  redirect(withParam(path, "erro", message));
}

export function done(path: string, message: string): never {
  redirect(withParam(path, "ok", message));
}

function withParam(path: string, key: string, value: string) {
  const [base, qs = ""] = path.split("?");
  const params = new URLSearchParams(qs);
  params.delete("erro");
  params.delete("ok");
  params.set(key, value);
  return `${base}?${params.toString()}`;
}
