/** Saldo por produto (quantidades com até 3 casas decimais). */
export function stockBalance(movements: { product_id: string; quantity: number | string }[]): Map<string, number> {
  const milli = new Map<string, number>();
  for (const m of movements) milli.set(m.product_id, (milli.get(m.product_id) ?? 0) + Math.round(Number(m.quantity) * 1000));
  return new Map([...milli].map(([k, v]) => [k, v / 1000]));
}

export type ProductInput = {
  kind: "product" | "service";
  name: string;
  unit: string;
  price_cents: number;
  cost_cents: number;
  ncm: string | null;
  service_code: string | null;
};

/** Validação mínima para que o item possa ir para uma nota fiscal. Mensagens em português. */
export function validateProduct(p: ProductInput): string[] {
  const errors: string[] = [];
  if (!p.name.trim()) errors.push("Informe o nome.");
  if (p.price_cents < 0 || p.cost_cents < 0) errors.push("Preço e custo não podem ser negativos.");
  if (p.kind === "product" && !/^\d{8}$/.test(p.ncm ?? "")) errors.push("NCM deve ter 8 dígitos.");
  if (p.kind === "service" && !/^\d{1,2}\.\d{2}$/.test(p.service_code ?? "")) errors.push("Informe o código do serviço (LC 116), ex.: 17.01.");
  return errors;
}

export const MOVEMENT_LABEL: Record<string, string> = {
  purchase: "Compra",
  sale: "Venda",
  adjustment: "Ajuste",
  return: "Devolução",
  initial: "Saldo inicial",
};
