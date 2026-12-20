const U = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(C[c]!);
  if (r < 20) { if (r) parts.push(U[r]!); }
  else { parts.push(D[Math.floor(r / 10)]! + (r % 10 ? " e " + U[r % 10]! : "")); }
  return parts.join(" e ");
}

export function inteiroExtenso(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "zero";
  const grupos: [number, string, string][] = [
    [1_000_000_000, "bilhão", "bilhões"],
    [1_000_000, "milhão", "milhões"],
    [1000, "mil", "mil"],
  ];
  const partes: number[] = [];
  const out: string[] = [];
  let resto = n;
  for (const [v, s, p] of grupos) {
    const q = Math.floor(resto / v);
    resto %= v;
    if (q) {
      out.push(v === 1000 && q === 1 ? "mil" : `${ate999(q)} ${q === 1 ? s : p}`);
      partes.push(q);
    }
  }
  if (resto) out.push(ate999(resto));
  if (out.length === 1) return out[0]!;
  const last = out.pop()!;
  const conecta = resto > 0 && (resto < 100 || resto % 100 === 0) ? " e " : " ";
  return out.join(" ") + conecta + last;
}

export function reaisExtenso(valor: number): string {
  const inteiro = Math.floor(valor);
  const cent = Math.round((valor - inteiro) * 100);
  const milhao = inteiro >= 1_000_000 && inteiro % 1_000_000 === 0;
  let s = inteiro ? `${inteiroExtenso(inteiro)}${milhao ? " de" : ""} ${inteiro === 1 ? "real" : "reais"}` : "";
  if (cent) s += `${s ? " e " : ""}${inteiroExtenso(cent)} ${cent === 1 ? "centavo" : "centavos"}`;
  return s || "zero reais";
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
