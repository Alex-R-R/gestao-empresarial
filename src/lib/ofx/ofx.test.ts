import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decodeOFX, parseOFX } from "./parse";

const fixture = (n: string) => readFileSync(path.join(__dirname, "fixtures", n), "utf8");

describe("parseOFX", () => {
  it("SGML Itaú/BB sem tags de fechamento", () => {
    const r = parseOFX(fixture("itau-sgml.ofx"));
    expect(r.bankId).toBe("0341");
    expect(r.accountId).toBe("12345-6");
    expect(r.transactions).toEqual([
      { fitid: "20261201001", postedAt: "2026-12-01", amountCents: 150000, memo: "PIX RECEBIDO CLIENTE X" },
      { fitid: "20261203002", postedAt: "2026-12-03", amountCents: -123456, memo: "PAGTO BOLETO ALUGUEL" },
      { fitid: "20261204003", postedAt: "2026-12-04", amountCents: -1290, memo: "TARIFA" },
    ]);
  });
  it("OFX 2 em XML com entidades", () => {
    const r = parseOFX(fixture("xml.ofx"));
    expect(r.transactions).toEqual([{ fitid: "abc-1", postedAt: "2026-11-10", amountCents: 9990, memo: "Depósito & transferência" }]);
  });
  it("fitid ausente gera id estável a partir dos dados", () => {
    const txt = "<OFX><STMTTRN><DTPOSTED>20261101<TRNAMT>-5.00<MEMO>X</STMTTRN></OFX>";
    const a = parseOFX(txt).transactions[0].fitid;
    expect(a).toBeTruthy();
    expect(parseOFX(txt).transactions[0].fitid).toBe(a);
  });
  it("arquivo sem transações é erro", () => {
    expect(() => parseOFX("isso não é um OFX")).toThrow(/OFX/);
  });
});

describe("decodeOFX", () => {
  it("decodifica windows-1252 quando o cabeçalho pede", () => {
    const bytes = new Uint8Array([...Buffer.from("CHARSET:1252\n<MEMO>DEP"), 0xd3, ...Buffer.from("SITO")]);
    expect(decodeOFX(bytes)).toContain("DEPÓSITO");
  });
  it("mantém UTF-8", () => {
    expect(decodeOFX(new Uint8Array(Buffer.from("<MEMO>Depósito")))).toContain("Depósito");
  });
});
