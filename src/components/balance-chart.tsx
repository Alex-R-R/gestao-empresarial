import { formatBRL } from "@/lib/money";
import type { CashflowRow } from "@/lib/finance/cashflow";

/** Barras de saldo por período; previsto em tom claro, negativo em terracota. */
export function BalanceChart({ rows, label }: { rows: CashflowRow[]; label: (p: string) => string }) {
  if (rows.length === 0) return null;
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.balanceCents)));
  const hasNeg = rows.some((r) => r.balanceCents < 0);
  const H = 160;
  const zero = hasNeg ? H / 2 : H;
  const scale = (hasNeg ? H / 2 : H) / max;
  const w = 100 / rows.length;
  return (
    <figure className="panel p-4">
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label="Saldo por período">
        {rows.map((r, i) => {
          const h = Math.max(0.5, Math.abs(r.balanceCents) * scale);
          const y = r.balanceCents >= 0 ? zero - h : zero;
          const fill = r.balanceCents < 0 ? "var(--color-saida)" : r.projected ? "var(--color-rio-100)" : "var(--color-rio-800)";
          return (
            <rect key={r.period} x={i * w + w * 0.15} width={w * 0.7} y={y} height={h} fill={fill} opacity={r.projected && r.balanceCents < 0 ? 0.5 : 1}>
              <title>{`${label(r.period)}: ${formatBRL(r.balanceCents)}${r.projected ? " (previsto)" : ""}`}</title>
            </rect>
          );
        })}
        <line x1="0" x2="100" y1={zero} y2={zero} stroke="var(--color-line)" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-rio-800 align-middle" />Saldo realizado</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-rio-100 align-middle" />Saldo previsto</span>
        <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-saida align-middle" />Negativo</span>
      </figcaption>
    </figure>
  );
}
