export type EntryStatus = "open" | "overdue" | "partial" | "paid";

type Amounts = { amount_cents: number; paid_cents: number; due_date: string };

export function openCents(e: Pick<Amounts, "amount_cents" | "paid_cents">): number {
  return Math.max(0, e.amount_cents - e.paid_cents);
}

export function entryStatus(e: Amounts, today: string): EntryStatus {
  if (e.paid_cents >= e.amount_cents) return "paid";
  if (e.paid_cents > 0) return "partial";
  return e.due_date < today ? "overdue" : "open";
}

export const STATUS_LABEL: Record<EntryStatus, string> = {
  open: "Em aberto",
  overdue: "Vencido",
  partial: "Pago em parte",
  paid: "Pago",
};

export const STATUS_TONE = { open: "neutral", overdue: "bad", partial: "warn", paid: "good" } as const;
