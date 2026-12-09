import { parseBRL } from "@/lib/money";

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const optStr = (f: FormData, k: string) => str(f, k) || null;
export const bool = (f: FormData, k: string) => f.get(k) === "on";

/** Valor monetário do formulário em centavos, ou null se vazio/inválido. */
export function cents(f: FormData, k: string): number | null {
  const v = str(f, k);
  if (!v) return null;
  try {
    return parseBRL(v);
  } catch {
    return null;
  }
}

export function int(f: FormData, k: string, fallback: number): number {
  const n = Number.parseInt(str(f, k), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function decimal(f: FormData, k: string): number | null {
  const v = str(f, k).replace(/\./g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const isISODate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Centavos → texto para input ("1234,56"). */
export function centsInput(c: number | null | undefined): string {
  if (c == null) return "";
  return (c / 100).toFixed(2).replace(".", ",");
}
