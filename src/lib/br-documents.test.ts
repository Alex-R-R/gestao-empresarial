import { describe, expect, it } from "vitest";
import { formatDocument, isValidCNPJ, isValidCPF, onlyDigits } from "./br-documents";

describe("documentos brasileiros", () => {
  it("onlyDigits remove pontuação", () => expect(onlyDigits("11.222.333/0001-81")).toBe("11222333000181"));
  it("CNPJ válido", () => expect(isValidCNPJ("11.222.333/0001-81")).toBe(true));
  it("CNPJ com dígito errado", () => expect(isValidCNPJ("11.222.333/0001-82")).toBe(false));
  it("CNPJ repetido", () => expect(isValidCNPJ("00000000000000")).toBe(false));
  it("CPF válido", () => expect(isValidCPF("529.982.247-25")).toBe(true));
  it("CPF repetido", () => expect(isValidCPF("111.111.111-11")).toBe(false));
  it("CPF curto", () => expect(isValidCPF("123")).toBe(false));
  it("formata CPF e CNPJ", () => {
    expect(formatDocument("52998224725")).toBe("529.982.247-25");
    expect(formatDocument("11222333000181")).toBe("11.222.333/0001-81");
  });
});
