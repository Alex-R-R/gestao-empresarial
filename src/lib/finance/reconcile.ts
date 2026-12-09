import { daysBetween } from "@/lib/dates";
import { openCents } from "./status";

export type BankTx = { fitid: string; postedAt: string; amountCents: number };
export type OpenEntry = { id: string; kind: "receivable" | "payable"; amount_cents: number; paid_cents: number; due_date: string };

export const MATCH_WINDOW_DAYS = 5;

/**
 * Sugere qual título cada transação do extrato quita: mesmo valor em aberto,
 * crédito ↔ a receber e débito ↔ a pagar, vencimento a até 5 dias. Cada título casa uma vez,
 * priorizando a menor distância de datas.
 */
export function suggestMatches(txs: BankTx[], entries: OpenEntry[]): Map<string, string> {
  const pairs: { fitid: string; entryId: string; dist: number }[] = [];
  for (const t of txs) {
    const kind = t.amountCents > 0 ? "receivable" : "payable";
    for (const e of entries) {
      if (e.kind !== kind || openCents(e) !== Math.abs(t.amountCents)) continue;
      const dist = Math.abs(daysBetween(e.due_date, t.postedAt));
      if (dist <= MATCH_WINDOW_DAYS) pairs.push({ fitid: t.fitid, entryId: e.id, dist });
    }
  }
  pairs.sort((a, b) => a.dist - b.dist);
  const result = new Map<string, string>();
  const used = new Set<string>();
  for (const p of pairs) {
    if (result.has(p.fitid) || used.has(p.entryId)) continue;
    result.set(p.fitid, p.entryId);
    used.add(p.entryId);
  }
  return result;
}
