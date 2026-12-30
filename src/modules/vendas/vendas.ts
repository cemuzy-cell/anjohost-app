// CRM de vendas da Anjo Host (visão master): leads, etapas, preços oficiais e contrato preenchido.
import essencialMd from "./contratos/essencial.md?raw";
import operacaoMd from "./contratos/operacao.md?raw";

export type Etapa = "novo" | "contato" | "demo" | "proposta" | "contrato" | "cliente" | "perdido";
export type PlanoVenda = "essencial" | "operacao" | "sob_medida";

export const ETAPAS: { id: Etapa; label: string }[] = [
  { id: "novo", label: "Novo" },
  { id: "contato", label: "Em conversa" },
  { id: "demo", label: "Demonstração" },
  { id: "proposta", label: "Proposta" },
  { id: "contrato", label: "Contrato enviado" },
  { id: "cliente", label: "Cliente" },
  { id: "perdido", label: "Perdido" },
];

export const ORIGENS = ["WhatsApp", "Instagram", "Site", "E-mail", "Indicação", "Outro"] as const;

export type Lead = {
  id: string;
  created_at: string;
  updated_at: string;
  nome: string;
  empresa: string | null;
  documento: string | null;
  email: string | null;
  whatsapp: string | null;
  cidade: string | null;
  endereco: string | null;
  imoveis: string | null;
  unidades: number | null;
  plano: PlanoVenda | null;
  canais: string | null;
  manutencao: "padrao" | "completa";
  adicionais: string | null;
  pagamento: "pix" | "cartao";
  vencimento: number | null;
  inicio: string | null;
  origem: string | null;
  etapa: Etapa;
  proximo_passo: string | null;
  proximo_em: string | null;
  desconto_extra_pct: number;
  anuidade_manual: number | null;
  manutencao_manual: number | null;
  notas: string | null;
};

export const ANUIDADE_CHEIA: Record<"essencial" | "operacao", number> = { essencial: 648.4, operacao: 1621 };
const r2 = (n: number) => Math.round(Number((n * 100).toFixed(6))) / 100;

/** Plano pela regra de unidades (quarto alugado separado conta como 1 unidade). */
export function planoPorUnidades(u: number | null | undefined): PlanoVenda | null {
  if (!u || u < 1) return null;
  if (u <= 4) return "essencial";
  if (u <= 40) return "operacao";
  return "sob_medida";
}

export function valorManutencao(plano: PlanoVenda | null, tipo: "padrao" | "completa", unidades: number | null): number | null {
  if (plano === "essencial") return tipo === "padrao" ? 100 : 500;
  if (plano === "operacao") {
    if (tipo === "padrao") return 200;
    return (unidades ?? 0) > 20 ? 850 : 700;
  }
  return null;
}

/** Anuidade e manutenção do lead: contrato direto tem 15% de desconto; desconto extra opcional; valores manuais prevalecem. */
export function precos(l: Pick<Lead, "plano" | "unidades" | "manutencao" | "desconto_extra_pct" | "anuidade_manual" | "manutencao_manual">) {
  const plano = l.plano ?? planoPorUnidades(l.unidades);
  const cheia = plano === "essencial" || plano === "operacao" ? ANUIDADE_CHEIA[plano] : null;
  const direta = cheia != null ? r2(cheia * 0.85) : null;
  const calculada = direta != null ? r2(direta * (1 - (Number(l.desconto_extra_pct) || 0) / 100)) : null;
  const anuidade = l.anuidade_manual != null ? Number(l.anuidade_manual) : calculada;
  const manutencao = l.manutencao_manual != null ? Number(l.manutencao_manual) : valorManutencao(plano, l.manutencao, l.unidades);
  const parcela12 = cheia != null ? r2(cheia / 12) : null;
  const mensalHotmart = parcela12 != null && manutencao != null ? r2(parcela12 + manutencao) : null;
  const primeiroAno = anuidade != null && manutencao != null ? r2(anuidade + manutencao * 12) : null;
  return { plano, cheia, direta, anuidade, manutencao, parcela12, mensalHotmart, primeiroAno };
}

export const brl = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// ---------------- contrato ----------------

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function inline(s: string) {
  return esc(s.replace(/\\([[\]_\\|*])/g, "$1"))
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[_{3,}\]/g, '<span class="linha"></span>');
}

/** Markdown simples do modelo (titulos, tabelas, listas, paragrafos) para HTML. */
export function mdParaHtml(md: string): string {
  const linhas = md.split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < linhas.length) {
    const l = linhas[i]!;
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("# ")) { out.push(`<h1>${inline(l.slice(2))}</h1>`); i++; continue; }
    if (l.startsWith("## ")) { out.push(`<h2>${inline(l.slice(3))}</h2>`); i++; continue; }
    if (l.trim() === "---") { out.push("<hr>"); i++; continue; }
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      while (i < linhas.length && linhas[i]!.startsWith("|")) {
        const cells = linhas[i]!.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      const [h, ...b] = rows;
      out.push(`<table><thead><tr>${h!.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\d+\.\s/.test(l) && !/^\d+\.\d/.test(l)) {
      const itens: string[] = [];
      while (i < linhas.length && /^\d+\.\s/.test(linhas[i]!) && !/^\d+\.\d/.test(linhas[i]!)) { itens.push(linhas[i]!.replace(/^\d+\.\s/, "")); i++; }
      out.push(`<ol>${itens.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`);
      continue;
    }
    const par: string[] = [];
    while (i < linhas.length && linhas[i]!.trim() && !/^(#|\||---)/.test(linhas[i]!) && !(/^\d+\.\s/.test(linhas[i]!) && !/^\d+\.\d/.test(linhas[i]!))) {
      par.push(linhas[i]!.replace(/\\$/, ""));
      i++;
    }
    out.push(`<p>${par.map(inline).join("<br>")}</p>`);
  }
  return out.join("\n");
}

const vazio = "<span class=\"linha\"></span>";

/** Preenche o modelo oficial (Essencial ou Operação) com os dados do lead. */
export function contratoMarkdown(l: Lead, hoje = new Date()): string {
  const p = precos(l);
  if (p.plano !== "essencial" && p.plano !== "operacao") throw new Error("Contrato modelo só para os planos Essencial e Operação. Acima de 40 unidades a proposta é sob medida.");
  const base = p.plano === "essencial" ? essencialMd : operacaoMd;
  const nomePlano = p.plano === "essencial" ? "Essencial" : "Operação";
  const descExtra = Number(l.desconto_extra_pct) || 0;
  const anuidadeTxt =
    p.anuidade == null ? vazio
      : `${brl(p.anuidade)} (valor cheio: ${brl(p.cheia)}; contrato direto com 15% de desconto${descExtra ? ` e mais ${descExtra}% de desconto no 1º ano` : ""})`;
  const manutTxt = `${l.manutencao === "completa" ? "Completa" : "Padrão"} ${brl(p.manutencao)} por mês`;
  const exemplo = p.anuidade != null ? num(Math.round((p.anuidade / 365) * 200 * 100) / 100) : "";
  const campos: Record<string, string> = {
    contratante: [l.empresa, l.nome].filter(Boolean).join(" · ") || vazio,
    documento: l.documento || vazio,
    endereco: l.endereco || vazio,
    imoveis: l.imoveis || vazio,
    unidades: l.unidades ? String(l.unidades) : vazio,
    canais: l.canais || vazio,
    anuidade: anuidadeTxt,
    manutencao: manutTxt,
    adicionais: l.adicionais || "Nenhum",
    pagamento: l.pagamento === "cartao" ? "Cartão de crédito" : "PIX",
    vencimento: l.vencimento ? String(l.vencimento) : "__",
    inicio: l.inicio ? dataBR(l.inicio) : vazio,
    email: l.email || vazio,
    anuidade_valor: p.anuidade != null ? num(p.anuidade) : "____",
    anuidade_desc: p.cheia != null
      ? `, já com 15% de desconto sobre o valor cheio de ${brl(p.cheia)}${descExtra ? ` e mais ${descExtra}% de desconto concedido para o 1º ano` : ""}`
      : "",
    exemplo_prorata: exemplo,
    data: `${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}`,
  };
  let md = base.replace(/\{\{(\w+)\}\}/g, (_, k: string) => campos[k] ?? "");
  // o modelo traz as duas opções de manutenção do plano na tabela 3.1; a escolhida fica no quadro-resumo
  md = md.replace(/^# .*$/m, `# Contrato de Prestação de Serviços — Anjo Host · Plano ${nomePlano}`);
  return md;
}

export function contratoHtml(l: Lead): string {
  const corpo = mdParaHtml(contratoMarkdown(l));
  const titulo = `Contrato Anjo Host - ${l.empresa || l.nome}`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
@page{size:A4;margin:18mm 16mm}
body{font-family:Georgia,'Times New Roman',serif;color:#1A201E;font-size:10.5pt;line-height:1.5;max-width:780px;margin:24px auto;padding:0 20px}
.topo{display:flex;align-items:center;gap:10px;border-bottom:2px solid #1E3D3A;padding-bottom:10px;margin-bottom:18px}
.topo img{height:34px}.topo span{font:600 13pt Helvetica,Arial,sans-serif;color:#1E3D3A}.topo em{font-style:normal;color:#B8892F}
h1{font:600 16pt Helvetica,Arial,sans-serif;color:#1E3D3A;margin:0 0 14px}
h2{font:600 12pt Helvetica,Arial,sans-serif;color:#1E3D3A;margin:22px 0 8px;border-bottom:1px solid #E4DCCF;padding-bottom:4px}
table{width:100%;border-collapse:collapse;margin:8px 0 12px;font-size:9.5pt}
th,td{border:1px solid #D8CFC2;padding:5px 8px;text-align:left;vertical-align:top}
th{background:#1E3D3A;color:#F4EFE7;font-family:Helvetica,Arial,sans-serif;font-weight:600}
tr:nth-child(even) td{background:#FAF7F2}
p{margin:6px 0}ol{margin:6px 0 6px 20px;padding:0}li{margin:3px 0}
hr{border:0;border-top:1px solid #D8CFC2;margin:28px 0 10px}
.linha{display:inline-block;min-width:180px;border-bottom:1px solid #1A201E;height:1em}
.barra{position:sticky;top:0;background:#F4EFE7;border:1px solid #E4DCCF;border-radius:10px;padding:10px 14px;margin-bottom:16px;font:10pt Helvetica,Arial,sans-serif;display:flex;justify-content:space-between;align-items:center;gap:10px}
.barra button{background:#1E3D3A;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
@media print{.barra{display:none}body{margin:0;max-width:none}}
</style></head><body>
<div class="barra"><span>Confira os dados e use <b>Salvar como PDF</b> na janela de impressão.</span><button onclick="window.print()">Imprimir / salvar PDF</button></div>
<div class="topo"><img src="${location.origin}/anjohost-logo.svg" alt=""><span>Anjo <em>Host</em></span></div>
${corpo}
</body></html>`;
}
