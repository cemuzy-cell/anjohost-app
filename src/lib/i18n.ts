// Idioma, moeda e fuso do cliente atual (Anjo Host LATAM).
// O idioma vem do cadastro do cliente (ah_clientes.idioma) e pode ser trocado pela pessoa no menu da conta.
import { ES } from "@/lib/i18n-es";
import { EN } from "@/lib/i18n-en";

export type Idioma = "pt" | "es" | "en";
export type Moeda = "BRL" | "MXN" | "COP" | "USD" | "EUR" | "AED" | "SAR" | "QAR";
export type Pais = "BR" | "MX" | "CO" | "AR" | "CL" | "UY" | "PE" | "PT" | "ES" | "AE" | "SA" | "QA" | "AO" | "CV" | "OUTRO";

export type Local = { idioma: Idioma; moeda: Moeda; fuso: string; pais: Pais };

const PADRAO: Local = { idioma: "pt", moeda: "BRL", fuso: "America/Sao_Paulo", pais: "BR" };
const CHAVE_IDIOMA = "ah_idioma";

let atual: Local = { ...PADRAO };
const ouvintes = new Set<() => void>();

export const IDIOMAS: Record<Idioma, string> = { pt: "Português", es: "Español", en: "English" };
export const MOEDAS: Record<Moeda, string> = { BRL: "Real (R$)", MXN: "Peso mexicano (MX$)", COP: "Peso colombiano (COL$)", USD: "Dólar (US$)", EUR: "Euro (€)", AED: "Dirham (AED)", SAR: "Rial saudita (SAR)", QAR: "Rial catariano (QAR)" };
export const PAISES: Record<Pais, string> = { BR: "Brasil", MX: "México", CO: "Colômbia", AR: "Argentina", CL: "Chile", UY: "Uruguai", PE: "Peru", PT: "Portugal", ES: "Espanha", AE: "Emirados Árabes", SA: "Arábia Saudita", QA: "Catar", AO: "Angola", CV: "Cabo Verde", OUTRO: "Outro" };
export const FUSOS: Record<string, string> = {
  "America/Sao_Paulo": "Brasília (UTC−3)",
  "America/Mexico_City": "Cidade do México (UTC−6)",
  "America/Cancun": "Cancún (UTC−5)",
  "America/Bogota": "Bogotá (UTC−5)",
  "America/Argentina/Buenos_Aires": "Buenos Aires (UTC−3)",
  "America/Santiago": "Santiago",
  "America/Montevideo": "Montevidéu (UTC−3)",
  "America/Lima": "Lima (UTC−5)",
  "Europe/Lisbon": "Lisboa",
  "Europe/Madrid": "Madri",
  "Africa/Luanda": "Luanda (UTC+1)",
  "Atlantic/Cape_Verde": "Cabo Verde (UTC−1)",
  "Asia/Dubai": "Dubai (UTC+4)",
  "Asia/Riyadh": "Riad (UTC+3)",
  "Asia/Qatar": "Doha (UTC+3)",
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
  PT: { idioma: "pt", moeda: "EUR", fuso: "Europe/Lisbon" },
  ES: { idioma: "es", moeda: "EUR", fuso: "Europe/Madrid" },
  AE: { idioma: "en", moeda: "AED", fuso: "Asia/Dubai" },
  SA: { idioma: "en", moeda: "SAR", fuso: "Asia/Riyadh" },
  QA: { idioma: "en", moeda: "QAR", fuso: "Asia/Qatar" },
  AO: { idioma: "pt", moeda: "USD", fuso: "Africa/Luanda" },
  CV: { idioma: "pt", moeda: "EUR", fuso: "Atlantic/Cape_Verde" },
  OUTRO: { idioma: "en", moeda: "USD", fuso: "America/Mexico_City" },
};

function lerPreferencia(): Idioma | null {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(CHAVE_IDIOMA) : null;
    return v === "pt" || v === "es" || v === "en" ? v : null;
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
  if (atual.idioma === "pt") return atual.pais === "PT" ? "pt-PT" : atual.pais === "AO" ? "pt-AO" : atual.pais === "CV" ? "pt-CV" : "pt-BR";
  if (atual.idioma === "en") return atual.pais === "AE" ? "en-AE" : atual.pais === "SA" ? "en-SA" : atual.pais === "QA" ? "en-QA" : "en-US";
  if (atual.pais === "ES") return "es-ES";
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
  return { BRL: "R$", MXN: "MX$", COP: "COL$", USD: "US$", EUR: "€", AED: "AED", SAR: "SAR", QAR: "QAR" }[m];
}

/** Traduz um texto da interface. Sem traducao, devolve o original. */
export function t(pt: string): string {
  if (atual.idioma === "pt") return pt;
  return dicionario()[pt] ?? pt;
}

/** Dicionario do idioma atual (vazio em portugues). */
export function dicionario(): Record<string, string> {
  return atual.idioma === "es" ? ES : atual.idioma === "en" ? EN : {};
}

/** Nome do canal para exibir: fora do Brasil a Decolar se chama Despegar. */
export function nomeCanal(nome: string): string {
  if (atual.pais === "BR") return nome;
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
  document.documentElement.lang = locale();
  if (atual.idioma !== "pt" && !tradutorLigado) {
    tradutorLigado = true;
    void import("@/lib/i18n-dom").then((m) => m.ligarTradutor());
  }
}
