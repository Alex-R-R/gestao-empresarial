import type { CSSProperties } from "react";

export type CompanyTheme = { primary?: string | null; sidebar?: string | null };

export function normalizeHex(v: string | null | undefined): string | null {
  const m = (v ?? "").trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(m)) return "#" + m.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(m) ? "#" + m : null;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

/** Mistura `hex` com `target` (0 = original, 1 = target). */
const mix = (hex: string, target: string, t: number) => toHex(rgb(hex).map((v, i) => v + (rgb(target)[i] - v) * t));

/** Cor de texto legível sobre o fundo dado. */
export function contrastText(bg: string): string {
  return contrast(bg, "#ffffff") >= contrast(bg, "#1f1b1a") ? "#ffffff" : "#1f1b1a";
}

/** Versão da cor escurecida até ter contraste AA (4,5:1) sobre branco, para links e textos. */
function inkOnWhite(hex: string): string {
  let c = hex;
  for (let t = 0; contrast(c, "#ffffff") < 4.5 && t <= 1; t += 0.05) c = mix(hex, "#000000", t);
  return c;
}

/** Variáveis CSS que trocam as cores do app para as da empresa. Vazio = tema padrão. */
export function companyThemeStyle(theme: CompanyTheme | null | undefined): CSSProperties {
  const style: Record<string, string> = {};
  const primary = normalizeHex(theme?.primary);
  const sidebar = normalizeHex(theme?.sidebar);
  if (primary) {
    style["--color-acai-600"] = primary;
    style["--color-acai-700"] = inkOnWhite(mix(primary, "#000000", 0.12));
    style["--color-acai-100"] = mix(primary, "#ffffff", 0.85);
    style["--color-on-primary"] = contrastText(primary);
  }
  if (sidebar) {
    style["--color-rio-950"] = sidebar;
    style["--color-rio-900"] = mix(sidebar, "#ffffff", 0.06);
    style["--color-rio-800"] = mix(sidebar, "#ffffff", 0.16);
    style["--color-rio-100"] = mix(sidebar, "#ffffff", 0.88);
  }
  return style as CSSProperties;
}
