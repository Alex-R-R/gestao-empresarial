export function onlyDigits(s: string): string {
  return s.replace(/\D/g, "");
}

function checkDigit(digits: number[], weights: number[]): number {
  const sum = digits.reduce((acc, d, i) => acc + d * weights[i], 0);
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export function isValidCPF(value: string): boolean {
  const d = onlyDigits(value).split("").map(Number);
  if (d.length !== 11 || d.every((x) => x === d[0])) return false;
  const d1 = (d.slice(0, 9).reduce((a, x, i) => a + x * (10 - i), 0) * 10) % 11 % 10;
  const d2 = (d.slice(0, 10).reduce((a, x, i) => a + x * (11 - i), 0) * 10) % 11 % 10;
  return d1 === d[9] && d2 === d[10];
}

export function isValidCNPJ(value: string): boolean {
  const d = onlyDigits(value).split("").map(Number);
  if (d.length !== 14 || d.every((x) => x === d[0])) return false;
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, ...w1];
  return checkDigit(d.slice(0, 12), w1) === d[12] && checkDigit(d.slice(0, 13), w2) === d[13];
}

export function isValidDocument(value: string): boolean {
  const n = onlyDigits(value).length;
  return n === 11 ? isValidCPF(value) : n === 14 ? isValidCNPJ(value) : false;
}

export function formatDocument(value: string): string {
  const d = onlyDigits(value);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return value;
}
