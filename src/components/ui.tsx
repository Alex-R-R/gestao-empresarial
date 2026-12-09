import Link from "next/link";
import type { ReactNode } from "react";
import { formatBRL } from "@/lib/money";

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-rio-950 sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function param(sp: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Mensagem de retorno das server actions (?ok= / ?erro=). */
export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const erro = param(sp, "erro");
  const ok = param(sp, "ok");
  if (!erro && !ok) return null;
  return (
    <p
      role={erro ? "alert" : "status"}
      className={`mb-5 rounded-[var(--radius-field)] border px-4 py-3 text-sm ${
        erro ? "border-saida/30 bg-saida-100 text-saida" : "border-entrada/30 bg-entrada-100 text-entrada"
      }`}
    >
      {erro ?? ok}
    </p>
  );
}

/** Valor em reais; `signed` colore entrada/saída. */
export function Money({ cents, signed = false, className = "" }: { cents: number; signed?: boolean; className?: string }) {
  const color = signed ? (cents < 0 ? "text-saida" : cents > 0 ? "text-entrada" : "") : "";
  return <span className={`num whitespace-nowrap ${color} ${className}`}>{formatBRL(cents)}</span>;
}

const TONES = {
  neutral: "bg-rio-100 text-rio-900",
  good: "bg-entrada-100 text-entrada",
  bad: "bg-saida-100 text-saida",
  warn: "bg-alerta-100 text-alerta",
  accent: "bg-acai-100 text-acai-700",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-start gap-3 p-8">
      <h2 className="text-lg font-bold text-rio-950">{title}</h2>
      {children && <div className="max-w-prose text-muted">{children}</div>}
      {action}
    </div>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-line" aria-label="Filtros">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          aria-current={i.key === current ? "page" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
            i.key === current ? "border-acai-600 text-acai-700" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="panel overflow-x-auto">{children}</div>;
}
