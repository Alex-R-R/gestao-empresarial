import { addMonthsISO } from "@/lib/dates";
import { splitCents } from "@/lib/money";
import type { SaleStatus } from "@/lib/types";

export type ItemInput = { quantity: number; unitPriceCents: number; discountCents: number };

/** Totais da venda em centavos. Mesmo cálculo usado em approve_sale no banco. */
export function saleTotals(items: ItemInput[], saleDiscountCents: number) {
  const itemsTotal = items.map((i) => Math.max(0, Math.round(i.quantity * i.unitPriceCents) - i.discountCents));
  const subtotal = itemsTotal.reduce((s, v) => s + v, 0);
  return { itemsTotal, subtotal, total: Math.max(0, subtotal - saleDiscountCents) };
}

export function installmentsFor(totalCents: number, n: number, firstDue: string) {
  return splitCents(totalCents, n).map((amountCents, i) => ({ amountCents, dueDate: addMonthsISO(firstDue, i) }));
}

const TRANSITIONS: Record<SaleStatus, SaleStatus[]> = {
  quote: ["order", "cancelled"],
  order: ["done", "cancelled"],
  done: [],
  cancelled: [],
};

export function canTransition(from: SaleStatus, to: SaleStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const SALE_STATUS_LABEL: Record<SaleStatus, string> = {
  quote: "Orçamento",
  order: "Pedido aprovado",
  done: "Concluído",
  cancelled: "Cancelado",
};

export const SALE_STATUS_TONE = { quote: "accent", order: "neutral", done: "good", cancelled: "bad" } as const;
