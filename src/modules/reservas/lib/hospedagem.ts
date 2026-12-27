// Regras da operacao de hospedagem (puras, testaveis): regua de mensagens, alertas, taxas e promocoes.
import { addDays, diffDays } from "./dates";

export type Reserva = {
  id: string;
  listing_id: string;
  guest_name: string;
  phone: string | null;
  email: string | null;
  guests: number | null;
  channel: string;
  check_in: string;
  check_out: string;
  total: number | null;
  valor_pago: number;
  status: string;
  ota_code: string | null;
  hora_entrada: string | null;
  hora_saida: string | null;
  guia_token: string;
  created_at: string;
};

export type Imovel = {
  id: string;
  name: string;
  short_name: string | null;
  hora_entrada_padrao: string;
  hora_saida_padrao: string;
  contrato_fim: string | null;
  proprietario: string | null;
  guia: Guia;
  active: boolean;
};

export type Guia = {
  endereco?: string | undefined;
  como_chegar?: string | undefined;
  acesso?: string | undefined; // instrucoes de entrada, senha do cofre etc.
  wifi_rede?: string | undefined;
  wifi_senha?: string | undefined;
  regras?: string | undefined;
  checkout?: string | undefined;
  contato?: string | undefined; // WhatsApp de atendimento
  recomendacoes?: { nome: string; tipo: string; descricao?: string | undefined; link?: string | undefined }[] | undefined;
};

export type Tarefa = {
  id: string;
  listing_id: string | null;
  booking_id: string | null;
  tipo: string;
  titulo: string;
  data: string;
  inicio_apos: string | null;
  terminar_ate: string | null;
  proxima_entrada: string | null;
  responsavel: string | null;
  status: "pendente" | "em_andamento" | "concluida" | "cancelada";
  automatica: boolean;
  observacao: string | null;
};

export type Modelo = {
  id: string;
  nome: string;
  gatilho: "confirmacao" | "antes_entrada" | "dia_entrada" | "durante" | "dia_saida" | "apos_saida";
  dias: number;
  hora: string;
  canais: string[];
  imoveis: string[];
  texto: string;
  ativo: boolean;
  ordem: number;
};

export type Envio = { id: string; modelo_id: string; booking_id: string; status: "enviada" | "pulada"; enviada_em: string };

export const GATILHOS: Record<Modelo["gatilho"], string> = {
  confirmacao: "Na confirmação da reserva",
  antes_entrada: "Dias antes da entrada",
  dia_entrada: "No dia da entrada",
  durante: "Durante a estadia (dias após a entrada)",
  dia_saida: "No dia da saída",
  apos_saida: "Dias após a saída",
};

export const VARIAVEIS = ["{primeiro_nome}", "{hospede}", "{imovel}", "{entrada}", "{saida}", "{hora_entrada}", "{hora_saida}", "{noites}", "{endereco}", "{wifi_rede}", "{wifi_senha}", "{link_guia}", "{link_ficha}"];

const dataBR = (k: string) => k.split("-").reverse().join("/");

export function renderizar(texto: string, r: Reserva, im: Imovel | undefined, appUrl: string): string {
  const g = im?.guia ?? {};
  const v: Record<string, string> = {
    "{primeiro_nome}": (r.guest_name || "").split(" ")[0] || "",
    "{hospede}": r.guest_name || "",
    "{imovel}": im?.short_name || im?.name || "",
    "{entrada}": dataBR(r.check_in),
    "{saida}": dataBR(r.check_out),
    "{hora_entrada}": r.hora_entrada || im?.hora_entrada_padrao || "15:00",
    "{hora_saida}": r.hora_saida || im?.hora_saida_padrao || "11:00",
    "{noites}": String(diffDays(r.check_in, r.check_out)),
    "{endereco}": g.endereco || "",
    "{wifi_rede}": g.wifi_rede || "",
    "{wifi_senha}": g.wifi_senha || "",
    "{link_guia}": `${appUrl}/h/${r.guia_token}`,
    "{link_ficha}": `${appUrl}/h/${r.guia_token}#ficha`,
  };
  return texto.replace(/\{[a-z_]+\}/g, (k) => v[k] ?? k);
}

/** Data em que a mensagem deve sair para esta reserva. */
export function dataDoEnvio(m: Modelo, r: Reserva): string | null {
  switch (m.gatilho) {
    case "confirmacao":
      return r.created_at.slice(0, 10);
    case "antes_entrada":
      return addDays(r.check_in, -Math.max(0, m.dias));
    case "dia_entrada":
      return r.check_in;
    case "durante": {
      const d = addDays(r.check_in, Math.max(1, m.dias));
      return d < r.check_out ? d : null;
    }
    case "dia_saida":
      return r.check_out;
    case "apos_saida":
      return addDays(r.check_out, Math.max(0, m.dias));
  }
}

export type ItemFila = { modelo: Modelo; reserva: Reserva; data: string; situacao: "atrasada" | "hoje" | "proxima" | "enviada" | "pulada" };

/** Fila de mensagens: o que esta atrasado, o que sai hoje e o que vem nos proximos dias. */
export function filaDeMensagens(modelos: Modelo[], reservas: Reserva[], envios: Envio[], hoje: string, diasAFrente = 7): ItemFila[] {
  const feito = new Map(envios.map((e) => [`${e.modelo_id}|${e.booking_id}`, e.status]));
  const out: ItemFila[] = [];
  for (const r of reservas) {
    if (r.status !== "confirmada") continue;
    for (const m of modelos) {
      if (!m.ativo) continue;
      if (m.canais.length && !m.canais.includes(r.channel)) continue;
      if (m.imoveis.length && !m.imoveis.includes(r.listing_id)) continue;
      const data = dataDoEnvio(m, r);
      if (!data) continue;
      const st = feito.get(`${m.id}|${r.id}`);
      if (st) {
        if (data >= addDays(hoje, -3)) out.push({ modelo: m, reserva: r, data, situacao: st });
        continue;
      }
      if (data > addDays(hoje, diasAFrente)) continue;
      if (data < addDays(hoje, -10)) continue; // muito antiga: nao cobra mais
      out.push({ modelo: m, reserva: r, data, situacao: data < hoje ? "atrasada" : data === hoje ? "hoje" : "proxima" });
    }
  }
  const ordem = { atrasada: 0, hoje: 1, proxima: 2, enviada: 3, pulada: 4 };
  return out.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || a.data.localeCompare(b.data) || a.modelo.ordem - b.modelo.ordem);
}

export type Alerta = { nivel: "alto" | "medio" | "info"; titulo: string; detalhe: string; link?: string };

export function alertas(p: {
  hoje: string;
  reservas: Reserva[];
  imoveis: Imovel[];
  tarefas: Tarefa[];
  pedidosNovos: number;
  avaliacoesSemResposta: number;
}): Alerta[] {
  const { hoje } = p;
  const im = new Map(p.imoveis.map((i) => [i.id, i]));
  const nome = (id: string | null) => (id && (im.get(id)?.short_name || im.get(id)?.name)) || "Imóvel";
  const ativas = p.reservas.filter((r) => r.status === "confirmada" && r.check_out >= hoje);
  const semana = addDays(hoje, 7);
  const out: Alerta[] = [];

  for (const r of ativas) {
    const total = Number(r.total ?? 0);
    const direta = r.channel === "direto" || r.channel === "outro";
    if (direta && total > 0 && Number(r.valor_pago) < total && r.check_in <= semana)
      out.push({ nivel: r.check_in <= hoje ? "alto" : "medio", titulo: `Pagamento pendente · ${r.guest_name}`, detalhe: `${nome(r.listing_id)} · entrada ${dataBR(r.check_in)} · falta R$ ${(total - Number(r.valor_pago)).toFixed(2).replace(".", ",")}`, link: "/reservas/hospedes" });
    if (r.total == null && r.check_in <= semana)
      out.push({ nivel: "medio", titulo: `Reserva sem valor · ${r.guest_name}`, detalhe: `${nome(r.listing_id)} · ${dataBR(r.check_in)} a ${dataBR(r.check_out)} · o financeiro fica incompleto`, link: "/reservas" });
    const padraoE = im.get(r.listing_id)?.hora_entrada_padrao ?? "15:00";
    const padraoS = im.get(r.listing_id)?.hora_saida_padrao ?? "11:00";
    if (r.hora_entrada && r.hora_entrada < padraoE && r.check_in >= hoje && r.check_in <= semana)
      out.push({ nivel: "medio", titulo: `Check-in antecipado · ${r.guest_name}`, detalhe: `${nome(r.listing_id)} · ${dataBR(r.check_in)} às ${r.hora_entrada} (padrão ${padraoE}) · confira a limpeza anterior`, link: "/reservas/tarefas" });
    if (r.hora_saida && r.hora_saida > padraoS && r.check_out >= hoje && r.check_out <= semana)
      out.push({ nivel: "info", titulo: `Check-out tardio · ${r.guest_name}`, detalhe: `${nome(r.listing_id)} · ${dataBR(r.check_out)} às ${r.hora_saida} (padrão ${padraoS})`, link: "/reservas/tarefas" });
  }
  const abertas = p.tarefas.filter((t) => t.status === "pendente" || t.status === "em_andamento");
  const atrasadas = abertas.filter((t) => t.data < hoje);
  if (atrasadas.length) out.push({ nivel: "alto", titulo: `${atrasadas.length} tarefa(s) atrasada(s)`, detalhe: atrasadas.slice(0, 3).map((t) => `${t.titulo} (${dataBR(t.data)})`).join(" · "), link: "/reservas/tarefas" });
  const semResp = abertas.filter((t) => !t.responsavel && t.data >= hoje && t.data <= addDays(hoje, 2));
  if (semResp.length) out.push({ nivel: "medio", titulo: `${semResp.length} tarefa(s) sem responsável nos próximos 3 dias`, detalhe: semResp.slice(0, 3).map((t) => `${t.titulo} (${dataBR(t.data)})`).join(" · "), link: "/reservas/tarefas" });
  const apertadas = abertas.filter((t) => t.tipo === "limpeza" && t.terminar_ate && t.data >= hoje && t.data <= addDays(hoje, 1));
  if (apertadas.length) out.push({ nivel: "info", titulo: `${apertadas.length} troca(s) de hóspede no mesmo dia`, detalhe: apertadas.map((t) => `${t.titulo} até ${t.terminar_ate}`).join(" · "), link: "/reservas/tarefas" });
  for (const i of p.imoveis) {
    if (i.active && i.contrato_fim && i.contrato_fim >= hoje && i.contrato_fim <= addDays(hoje, 60))
      out.push({ nivel: "medio", titulo: `Contrato do proprietário vence em ${diffDays(hoje, i.contrato_fim)} dia(s)`, detalhe: `${i.short_name || i.name}${i.proprietario ? ` · ${i.proprietario}` : ""} · fim em ${dataBR(i.contrato_fim)}`, link: "/financeiro" });
  }
  if (p.pedidosNovos) out.push({ nivel: "medio", titulo: `${p.pedidosNovos} pedido(s) de extra de hóspedes`, detalhe: "Responda pelo WhatsApp e marque como aceito ou recusado", link: "/reservas/hospedes" });
  if (p.avaliacoesSemResposta) out.push({ nivel: "info", titulo: `${p.avaliacoesSemResposta} avaliação(ões) sem resposta`, detalhe: "Responder rápido melhora a posição do anúncio", link: "/reservas/avaliacoes" });
  const peso = { alto: 0, medio: 1, info: 2 };
  return out.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
}

// ----- taxas extras e promocoes -----
export type TaxaExtra = { id: string; nome: string; cobranca: "por_estadia" | "por_noite" | "por_hospede_noite" | "percentual"; valor: number; a_partir_hospede: number; imoveis: string[]; opcional: boolean; ativo: boolean };
export type Promocao = { id: string; nome: string; tipo: "periodo" | "ultima_hora" | "antecedencia" | "estadia_longa" | "cupom"; desconto_pct: number; de: string | null; ate: string | null; dias: number | null; min_noites: number | null; codigo: string | null; imoveis: string[]; ativo: boolean };

export function valorDaTaxa(t: TaxaExtra, noites: number, hospedes: number, diarias: number): number {
  switch (t.cobranca) {
    case "por_estadia":
      return t.valor;
    case "por_noite":
      return t.valor * noites;
    case "por_hospede_noite":
      return t.valor * noites * Math.max(0, hospedes - Math.max(0, t.a_partir_hospede - 1));
    case "percentual":
      return (diarias * t.valor) / 100;
  }
}

export function promocaoAplica(p: Promocao, listingId: string, checkIn: string, noites: number, hoje: string, cupom?: string): boolean {
  if (!p.ativo) return false;
  if (p.imoveis.length && !p.imoveis.includes(listingId)) return false;
  if (p.min_noites && noites < p.min_noites) return false;
  const antecedencia = diffDays(hoje, checkIn);
  switch (p.tipo) {
    case "periodo":
      return (!p.de || checkIn >= p.de) && (!p.ate || checkIn <= p.ate);
    case "ultima_hora":
      return antecedencia >= 0 && antecedencia <= (p.dias ?? 3);
    case "antecedencia":
      return antecedencia >= (p.dias ?? 60);
    case "estadia_longa":
      return noites >= (p.min_noites ?? p.dias ?? 7);
    case "cupom":
      return !!cupom && !!p.codigo && cupom.trim().toUpperCase() === p.codigo.trim().toUpperCase() && (!p.ate || hoje <= p.ate);
  }
}

export type Politica = { id: string; nome: string; regras: { dias_antes: number; reembolso_pct: number }[]; padrao: boolean };

/** Quanto devolver se o hospede cancelar hoje. */
export function reembolso(pol: Politica | undefined, checkIn: string, hoje: string, valorPago: number): { pct: number; valor: number } {
  if (!pol || !pol.regras.length) return { pct: 0, valor: 0 };
  const dias = diffDays(hoje, checkIn);
  const regras = [...pol.regras].sort((a, b) => b.dias_antes - a.dias_antes);
  const r = regras.find((x) => dias >= x.dias_antes);
  const pct = r ? r.reembolso_pct : 0;
  return { pct, valor: Math.round(valorPago * pct) / 100 };
}

export const MODELOS_PADRAO: Omit<Modelo, "id">[] = [
  { nome: "Boas-vindas", gatilho: "confirmacao", dias: 0, hora: "10:00", canais: [], imoveis: [], ativo: true, ordem: 1,
    texto: "Olá, {primeiro_nome}! Sua reserva no {imovel} de {entrada} a {saida} está confirmada. Tudo o que você precisa para a estadia fica neste guia: {link_guia}. Antes da chegada, preencha por lá a ficha dos hóspedes, com documento e selfie de cada pessoa: {link_ficha}. Qualquer dúvida, é só responder por aqui." },
  { nome: "Instruções de chegada", gatilho: "antes_entrada", dias: 1, hora: "10:00", canais: [], imoveis: [], ativo: true, ordem: 2,
    texto: "Oi, {primeiro_nome}! Amanhã é dia de chegar. A entrada é a partir das {hora_entrada}. Endereço: {endereco}. Instruções de acesso, Wi-Fi e dicas do bairro: {link_guia}. Boa viagem!" },
  { nome: "Chegou bem?", gatilho: "dia_entrada", dias: 0, hora: "18:00", canais: [], imoveis: [], ativo: true, ordem: 3,
    texto: "{primeiro_nome}, espero que tenha chegado bem! O Wi-Fi é {wifi_rede}, senha {wifi_senha}. Se precisar de qualquer coisa durante a estadia, me chama por aqui." },
  { nome: "Dia da saída", gatilho: "dia_saida", dias: 0, hora: "08:00", canais: [], imoveis: [], ativo: true, ordem: 4,
    texto: "Bom dia, {primeiro_nome}! Hoje é o dia da saída, até as {hora_saida}. É só deixar as chaves como indicado no guia: {link_guia}. Obrigado pela estadia!" },
  { nome: "Obrigado e avaliação", gatilho: "apos_saida", dias: 1, hora: "11:00", canais: [], imoveis: [], ativo: true, ordem: 5,
    texto: "{primeiro_nome}, obrigado por ficar no {imovel}! Se puder, deixe sua avaliação: ela ajuda muito. Volte sempre!" },
];
