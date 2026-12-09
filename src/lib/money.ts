const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Formata centavos inteiros como moeda brasileira. */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/**
 * Converte texto em centavos. Aceita "1.234,56", "1234.56", "R$ 10", "-12,5".
 * A vírgula é decimal quando existe; sem vírgula, o último ponto seguido de 1–2 dígitos é decimal.
 */
export function parseBRL(input: string): number {
  let s = input.replace(/R\$|\s| /g, "");
  const negative = s.startsWith("-");
  s = s.replace(/^[-+]/, "");
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Valor inválido: ${input}`);
  const [int, frac = ""] = s.split(".");
  const cents = Number(int) * 100 + Number((frac + "00").slice(0, 2)) + (Number(frac[2] ?? 0) >= 5 ? 1 : 0);
  return negative ? -cents : cents;
}

/** Divide um total em partes inteiras cuja soma é exatamente o total; o resto vai para as primeiras. */
export function splitCents(total: number, parts: number): number[] {
  if (!Number.isInteger(parts) || parts < 1) throw new Error("Número de parcelas inválido");
  const base = Math.trunc(total / parts);
  const rest = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < Math.abs(rest) ? Math.sign(rest) : 0));
}
