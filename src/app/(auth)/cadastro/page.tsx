import Link from "next/link";
import { Flash, type SearchParams } from "@/components/ui";
import { signUp } from "../actions";

export const metadata = { title: "Criar conta" };

export default async function CadastroPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="mb-2 text-3xl font-bold text-rio-950">Criar conta</h1>
      <p className="mb-6 text-muted">Se você recebeu um convite, use o mesmo e-mail do convite.</p>
      <Flash sp={sp} />
      <form action={signUp} className="flex flex-col gap-4">
        <label className="field">
          <span>Seu nome</span>
          <input className="input" name="full_name" autoComplete="name" required />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Senha</span>
          <input className="input" name="password" type="password" minLength={8} autoComplete="new-password" required />
        </label>
        <button className="btn-primary mt-2">Criar conta</button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-acai-700 underline underline-offset-2">
          Entrar
        </Link>
      </p>
    </>
  );
}
