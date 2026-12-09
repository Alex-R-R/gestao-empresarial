import { BRAND } from "@/lib/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden flex-col justify-between bg-rio-950 p-12 text-rio-100 lg:flex">
        <p className="font-display text-2xl font-bold text-white">{BRAND.name}</p>
        <div className="max-w-md">
          <p className="font-display text-4xl font-bold leading-tight text-white">
            Quanto entra, quanto sai e quanto sobra, todo dia.
          </p>
          <p className="mt-4 text-rio-100/80">{BRAND.tagline}.</p>
        </div>
        <p className="text-sm text-rio-100/60">Cada empresa com seus próprios dados e sua própria equipe.</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </main>
  );
}
