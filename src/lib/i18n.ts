// Idioma, moeda e fuso do cliente atual (Anjo Host LATAM).
// O idioma vem do cadastro do cliente (ah_clientes.idioma) e pode ser trocado pela pessoa no menu da conta.
import { ES } from "@/lib/i18n-es";

export type Idioma = "pt" | "es";
export type Moeda = "BRL" | "MXN" | "COP" | "USD";
export type Pais = "BR" | "MX" | "CO" | "AR" | "CL" | "UY" | "PE" | "OUTRO";

export type Local = { idioma: Idioma; moeda: Moeda; fuso: string; pais: Pais };

const PADRAO: Local = { idioma: "pt", moeda: "BRL", fuso: "America/Sao_Paulo", pais: "BR" };
const CHAVE_IDIOMA = "ah_idioma";

let atual: Local = { ...PADRAO };
const ouvintes = new Set<() => void>();

export const IDIOMAS: Record<Idioma, string> = { pt: "Português", es: "Español" };
export const MOEDAS: Record<Moeda, string> = { BRL: "Real (R$)", MXN: "Peso mexicano (MX$)", COP: "Peso colombiano (COL$)", USD: "Dólar (US$)" };
export const PAISES: Record<Pais, string> = { BR: "Brasil", MX: "México", CO: "Colômbia", AR: "Argentina", CL: "Chile", UY: "Uruguai", PE: "Peru", OUTRO: "Outro" };
export const FUSOS: Record<string, string> = {
  "America/Sao_Paulo": "Brasília (UTC−3)",
  "America/Mexico_City": "Cidade do México (UTC−6)",
  "America/Cancun": "Cancún (UTC−5)",
  "America/Bogota": "Bogotá (UTC−5)",
  "America/Argentina/Buenos_Aires": "Buenos Aires (UTC−3)",
  "America/Santiago": "Santiago",
  "America/Montevideo": "Montevidéu (UTC−3)",
  "America/Lima": "Lima (UTC−5)",
};

/** Sugestao de moeda e fuso quando se escolhe o pais no cadastro do cliente. */
export const PADRAO_DO_PAIS: Record<Pais, Omit<Local, "pais">> = {
  BR: { idioma: "pt", moeda: "BRL", fuso: "America/Sao_Paulo" },
  MX: { idioma: "es", moeda: "MXN", fuso: "America/Mexico_City" },
  CO: { idioma: "es", moeda: "COP", fuso: "America/Bogota" },
  AR: { idioma: "es", moeda: "USD", fuso: "America/Argentina/Buenos_Aires" },
  CL: { idioma: "es", moeda: "USD", fuso: "America/Santiago" },
  UY: { idioma: "es", moeda: "USD", fuso: "America/Montevideo" },
  PE: { idioma: "es", moeda: "USD", fuso: "America/Lima" },
  OUTRO: { idioma: "es", moeda: "USD", fuso: "America/Mexico_City" },
};

function lerPreferencia(): Idioma | null {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(CHAVE_IDIOMA) : null;
    return v === "pt" || v === "es" ? v : null;
  } catch {
    return null;
  }
}

/** Chamado quando o acesso do cliente carrega. */
export function configurarLocal(p: Partial<Local> | null | undefined) {
  const base: Local = {
    idioma: (p?.idioma as Idioma) || PADRAO.idioma,
    moeda: (p?.moeda as Moeda) || PADRAO.moeda,
    fuso: p?.fuso || PADRAO.fuso,
    pais: (p?.pais as Pais) || PADRAO.pais,
  };
  const pref = lerPreferencia();
  atual = { ...base, idioma: pref ?? base.idioma };
  aplicarNoDocumento();
  ouvintes.forEach((f) => f());
}

/** A pessoa troca o idioma so para ela (fica salvo neste navegador). */
export function escolherIdioma(i: Idioma) {
  try {
    localStorage.setItem(CHAVE_IDIOMA, i);
  } catch {
    /* sem armazenamento: vale so nesta aba */
  }
  window.location.reload();
}

export function local(): Local {
  return atual;
}
export function idioma(): Idioma {
  return atual.idioma;
}
export function moeda(): Moeda {
  return atual.moeda;
}
export function fuso(): string {
  return atual.fuso;
}

/** Locale para Intl/toLocaleString: pt-BR, es-MX, es-CO ou es-419. */
export function locale(): string {
  if (atual.idioma === "pt") return "pt-BR";
  if (atual.pais === "MX") return "es-MX";
  if (atual.pais === "CO") return "es-CO";
  if (atual.pais === "AR") return "es-AR";
  if (atual.pais === "CL") return "es-CL";
  if (atual.pais === "UY") return "es-UY";
  if (atual.pais === "PE") return "es-PE";
  return "es-419";
}

/** Simbolo curto da moeda (para rotulos como "Valor (R$)"). */
export function simbolo(m: Moeda = atual.moeda): string {
  return { BRL: "R$", MXN: "MX$", COP: "COL$", USD: "US$" }[m];
}

/** Traduz um texto da interface. Sem traducao, devolve o original. */
export function t(pt: string): string {
  if (atual.idioma === "pt") return pt;
  return ES[pt] ?? pt;
}

/** Nome do canal para exibir: fora do Brasil a Decolar se chama Despegar. */
export function nomeCanal(nome: string): string {
  if (atual.idioma === "pt" && atual.pais === "BR") return nome;
  return nome.replace(/Decolar/g, "Despegar");
}

/** Dinheiro na moeda do cliente. */
export function dinheiro(v: number | null | undefined, digitos = 2): string {
  const n = Number(v ?? 0);
  return n.toLocaleString(locale(), { style: "currency", currency: atual.moeda, minimumFractionDigits: digitos, maximumFractionDigits: digitos });
}

export function onLocalChange(f: () => void) {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

let tradutorLigado = false;

function aplicarNoDocumento() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = atual.idioma === "es" ? "es" : "pt-BR";
  if (atual.idioma === "es" && !tradutorLigado) {
    tradutorLigado = true;
    void import("@/lib/i18n-dom").then((m) => m.ligarTradutor());
  }
}
