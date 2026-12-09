import { describe, expect, it } from "vitest";
import { companyThemeStyle, contrastText, normalizeHex } from "./theme";

describe("tema por empresa", () => {
  it("normaliza cores hex", () => {
    expect(normalizeHex("FBBB0C")).toBe("#fbbb0c");
    expect(normalizeHex("#abc")).toBe("#aabbcc");
    expect(normalizeHex("vermelho")).toBeNull();
  });
  it("escolhe texto escuro sobre dourado e claro sobre carvão", () => {
    expect(contrastText("#fbbb0c")).toBe("#1f1b1a");
    expect(contrastText("#1f1b1a")).toBe("#ffffff");
  });
  it("gera variáveis CSS só quando a empresa tem tema", () => {
    expect(companyThemeStyle({})).toEqual({});
    const s = companyThemeStyle({ primary: "#fbbb0c", sidebar: "#1f1b1a" }) as Record<string, string>;
    expect(s["--color-acai-600"]).toBe("#fbbb0c");
    expect(s["--color-on-primary"]).toBe("#1f1b1a");
    expect(s["--color-rio-950"]).toBe("#1f1b1a");
  });
  it("ignora cores inválidas", () => {
    expect(companyThemeStyle({ primary: "url(x)" })).toEqual({});
  });
});
