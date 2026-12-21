// Tradutor da tela para clientes em espanhol e ingles.
// Troca, no lugar, os textos da interface que estao no dicionario do idioma (ES ou EN) e o simbolo R$.
// So mexe no conteudo de nos de texto e em alguns atributos: nunca cria nem remove elementos,
// entao nao interfere no React. Campos digitados pela pessoa (input, textarea, editor) nao sao tocados.
import { dicionario, nomeCanal, simbolo } from "@/lib/i18n";

const ATRIBUTOS = ["placeholder", "title", "aria-label"] as const;
const PULAR = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "NOSCRIPT"]);

function traduzirTexto(s: string): string | null {
  const limpo = s.trim();
  if (!limpo) return null;
  let novo: string | undefined = dicionario()[limpo];
  if (novo === undefined) {
    // Rotulos com sufixo: "Valor (R$)", "Condomínio:", "Hóspede *" -> traduz a parte antes do sufixo.
    const m = limpo.match(/^(.+?)(\s*(?:\([^()]*\)|:|\*))$/);
    const base = m && m[1] ? dicionario()[m[1]] : undefined;
    novo = base !== undefined && m ? base + (m[2] ?? "") : limpo;
  }
  let txt: string = novo ?? limpo;
  if (txt.includes("Decolar")) txt = nomeCanal(txt);
  if (txt.includes("R$")) txt = txt.replace(/R\$/g, simbolo());
  if (txt === limpo) return null;
  const ini = s.length - s.trimStart().length;
  const fim = s.length - s.trimEnd().length;
  return s.slice(0, ini) + txt + s.slice(s.length - fim);
}

function deveIgnorar(el: Element | null): boolean {
  while (el) {
    if (PULAR.has(el.tagName)) return true;
    if ((el as HTMLElement).isContentEditable) return true;
    if (el.hasAttribute?.("data-no-translate")) return true;
    el = el.parentElement;
  }
  return false;
}

function traduzirNo(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    if (deveIgnorar(n.parentElement)) return;
    const v = traduzirTexto(n.nodeValue ?? "");
    if (v !== null && v !== n.nodeValue) n.nodeValue = v;
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return;
  const el = n as Element;
  // Atributos (placeholder, title, aria-label) sao traduzidos ate em input e textarea.
  for (const a of ATRIBUTOS) {
    const val = el.getAttribute(a);
    if (val) {
      const v = traduzirTexto(val);
      if (v !== null && v !== val) el.setAttribute(a, v);
    }
  }
  if (deveIgnorar(el)) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let c = w.nextNode();
  while (c) {
    if (c.nodeType === Node.TEXT_NODE) traduzirNo(c);
    else {
      const e = c as Element;
      for (const a of ATRIBUTOS) {
        const val = e.getAttribute(a);
        if (val) {
          const v = traduzirTexto(val);
          if (v !== null && v !== val) e.setAttribute(a, v);
        }
      }
    }
    c = w.nextNode();
  }
}

function traduzirTitulo() {
  const v = traduzirTexto(document.title);
  if (v !== null && v !== document.title) document.title = v;
}

export function ligarTradutor() {
  traduzirNo(document.body);
  traduzirTitulo();
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "characterData") traduzirNo(m.target);
      else if (m.type === "attributes") traduzirNo(m.target);
      else m.addedNodes.forEach(traduzirNo);
    }
  });
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATRIBUTOS] });
  const titulo = document.querySelector("title");
  if (titulo) new MutationObserver(traduzirTitulo).observe(titulo, { childList: true, characterData: true, subtree: true });
}

// Exportado para testes.
export const _traduzirTexto = traduzirTexto;
