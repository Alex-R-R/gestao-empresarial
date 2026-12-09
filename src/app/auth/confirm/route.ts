import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

/** Link de confirmação de e-mail do Supabase. */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const supabase = await createServerSupabase();
  const ok = tokenHash && type
    ? !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error
    : code
      ? !(await supabase.auth.exchangeCodeForSession(code)).error
      : false;
  const target = ok ? "/empresas" : "/entrar?erro=" + encodeURIComponent("Link inválido ou expirado. Entre ou peça um novo.");
  return NextResponse.redirect(new URL(target, request.url));
}
