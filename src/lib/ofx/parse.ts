import { parseBRL } from "@/lib/money";

export type OFXTransaction = { fitid: string; postedAt: string; amountCents: number; memo: string };
export type OFXStatement = { bankId?: string; accountId?: string; transactions: OFXTransaction[] };

/** Decodifica bytes do arquivo: windows-1252 quando o cabeçalho pede ou quando não é UTF-8 válido. */
export function decodeOFX(bytes: Uint8Array): string {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 600));
  const wants1252 = /CHARSET:\s*(1252|ISO-8859-1|8859-1)/i.test(head) || /encoding="(windows-1252|iso-8859-1)"/i.test(head);
  if (!wants1252) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // cai para windows-1252
    }
  }
  return new TextDecoder("windows-1252").decode(bytes);
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };

/** Lê o valor de uma tag em SGML (sem fechamento) ou XML. */
function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"));
  const v = m?.[1].trim();
  return v ? v.replace(/&(amp|lt|gt|quot|apos);/g, (e) => ENTITIES[e]) : undefined;
}

/** "20261201120000[-3:BRT]" → "2026-12-01" (data local do banco, sem converter fuso). */
function ofxDate(v: string): string {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) throw new Error(`Data OFX inválida: ${v}`);
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function stableId(postedAt: string, amountCents: number, memo: string, index: number): string {
  let h = 0;
  for (const ch of `${postedAt}|${amountCents}|${memo}|${index}`) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return `gen-${(h >>> 0).toString(36)}`;
}

export function parseOFX(text: string): OFXStatement {
  if (!/<OFX>/i.test(text)) throw new Error("Arquivo não parece ser um extrato OFX.");
  const blocks = text.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  const transactions = blocks.map((b, i) => {
    const postedAt = ofxDate(tag(b, "DTPOSTED") ?? "");
    const amountCents = parseBRL(tag(b, "TRNAMT") ?? "");
    const memo = tag(b, "MEMO") ?? tag(b, "NAME") ?? "";
    return { fitid: tag(b, "FITID") ?? stableId(postedAt, amountCents, memo, i), postedAt, amountCents, memo };
  });
  return { bankId: tag(text, "BANKID"), accountId: tag(text, "ACCTID"), transactions };
}
