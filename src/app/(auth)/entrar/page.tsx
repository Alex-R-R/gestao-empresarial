import Link from "next/link";
import { Flash, type SearchParams } from "@/components/ui";
import { signIn } from "../actions";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="mb-6 text-3xl font-bold text-rio-950">Entrar</h1>
      <Flash sp={sp} />
      <form action={signIn} className="flex flex-col gap-4">
        <label className="field">
          <span>E-mail</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Senha</span>
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="btn-primary mt-2">Entrar</button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-acai-600 underline underline-offset-2">
          Criar conta
        </Link>
      </p>
    </>
  );
}
