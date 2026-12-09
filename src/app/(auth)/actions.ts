"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createServerSupabase } from "@/lib/supabase/server";
import { fail } from "@/lib/session";

export async function signIn(formData: FormData) {
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) fail("/entrar", "E-mail ou senha incorretos.");
  redirect("/empresas");
}

export async function signUp(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) fail("/cadastro", "A senha precisa ter pelo menos 8 caracteres.");
  const supabase = await createServerSupabase();
  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password,
    options: {
      data: { full_name: String(formData.get("full_name") ?? "").trim() },
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });
  if (error) fail("/cadastro", traduzErro(error.message));
  if (!data.session) redirect("/entrar?ok=" + encodeURIComponent("Enviamos um link de confirmação para o seu e-mail."));
  redirect("/empresas");
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/entrar");
}

function traduzErro(msg: string) {
  if (/already registered/i.test(msg)) return "Este e-mail já tem conta. Entre com sua senha.";
  if (/password/i.test(msg)) return "Senha fraca. Use pelo menos 8 caracteres com letras e números.";
  return "Não foi possível criar a conta. Confira os dados e tente de novo.";
}
