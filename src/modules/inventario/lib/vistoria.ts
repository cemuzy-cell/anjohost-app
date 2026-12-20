export type Modo = "qtd" | "func" | "check";
export type Grupo = { titulo: string; modo: Modo; itens: string[] };

export const TIPOS_VISTORIA = ["Periódica", "Pós check-out", "Pré check-in", "Entrada imóvel", "Saída imóvel"];
export const RESULTADOS = ["Aprovado — pronto p/ check-in", "Aprovado com pendências", "Reprovado — refazer limpeza/reparo"];
export const RESULTADOS_IMPLANTACAO = ["Implantação concluída", "Implantação com pendências", "Em andamento"];

export const GRUPOS_VISTORIA: Grupo[] = [
  { titulo: "Inventário de cozinha", modo: "qtd", itens: ["Garfos", "Facas de mesa", "Colheres de sopa", "Colheres de chá/café", "Facas de cozinha", "Pratos rasos", "Pratos fundos", "Pratos de sobremesa", "Copos", "Taças de vinho", "Xícaras + pires", "Canecas", "Panelas", "Frigideiras", "Tábua de corte", "Escorredor de arroz", "Escorredor de louça", "Jarra / garrafa", "Abridor / saca-rolha", "Concha / espátula", "Pegador / colher pau", "Tigelas / potes", "Lixeira", "Panos de prato"] },
  { titulo: "Enxoval", modo: "qtd", itens: ["Lençóis (cima)", "Lençóis c/ elástico", "Fronhas", "Travesseiros", "Edredons / colchas", "Capas de edredom", "Toalhas de banho", "Toalhas de rosto", "Toalhas de piso", "Protetor de colchão", "Cobertores", "Almofadas"] },
  { titulo: "Eletrodomésticos e instalações", modo: "func", itens: ["Ar-condicionado + controle", "Geladeira / freezer", "Fogão / cooktop", "Micro-ondas", "TV + controle", "Wi-Fi / roteador", "Chuveiro (água quente)", "Máquina de lavar", "Ventilador", "Iluminação / lâmpadas", "Tomadas / disjuntores", "Torneiras / vazamentos", "Descarga / vaso", "Fechadura / porta / interfone"] },
  { titulo: "Conservação e limpeza", modo: "func", itens: ["Sala — piso e móveis", "Sala — sofá / estofados", "Sala — janelas / cortinas", "Sala — paredes / pintura", "Quarto — cama arrumada", "Quarto — armário / cabides", "Quarto — colchão", "Quarto — janelas / cortinas", "Banheiro — box / vidro", "Banheiro — vaso / pia", "Banheiro — rejunte / mofo", "Banheiro — espelho", "Cozinha — pia / bancada", "Cozinha — armários", "Cozinha — geladeira interna", "Cozinha — fogão / micro", "Área de serviço", "Varanda / sacada", "Lixo retirado", "Odor / ventilação"] },
  { titulo: "Amenities e recepção", modo: "qtd", itens: ["Papel higiênico (rolos)", "Sabonete / shampoo", "Saco de lixo", "Detergente / esponja", "Café / açúcar", "Água (garrafas)", "Chaves / cartões", "Pilhas controles", "Placa de regras"] },
];

export const GRUPOS_IMPLANTACAO: Grupo[] = [
  { titulo: "Quarto", modo: "check", itens: ["Cama box ou com estrado firme", "Colchão de boa qualidade", "Capa protetora de colchão (impermeável)", "2 travesseiros por hóspede", "Cortina blackout", "Guarda-roupa ou arara com cabides", "Ar-condicionado ou ventilador", "Espelho de corpo", "Abajur ou iluminação de cabeceira"] },
  { titulo: "Cozinha", modo: "check", itens: ["Geladeira e micro-ondas", "Cooktop ou fogão", "Jogo de panelas e frigideira", "Pratos, copos e talheres (mín. 2 jogos por hóspede)", "Xícaras e taças", "Utensílios: faca, tábua, abridor, concha, escumadeira", "Chaleira ou cafeteira", "Lixeira com tampa", "Itens de limpeza: vassoura, rodo, balde"] },
  { titulo: "Banheiro", modo: "check", itens: ["Chuveiro com boa pressão e água quente", "Box ou cortina", "Espelho", "Suporte para toalhas", "Lixeira com tampa", "Secador de cabelo (diferencial)"] },
  { titulo: "Sala e estar", modo: "check", itens: ["Sofá ou sofá-cama", "Smart TV com streaming", "Mesa de refeições ou bancada", "Iluminação aconchegante"] },
  { titulo: "Gerais", modo: "check", itens: ["Wi-Fi rápido e estável", "Fechadura digital ou gestão de chaves", "Ferro e tábua de passar (diferencial)", "Varal ou secadora (diferencial)", "Kit primeiros-socorros e extintor"] },
  { titulo: "Enxoval", modo: "check", itens: ["Roupas de cama e banho (Anjo Host)", "Capa de colchão (proprietário)", "Mantas ou cobertores extras"] },
];

export type ItemValor = { qtd?: string; st?: "ok" | "rep" | "nao" | "falta" | undefined; obs?: string };
export type Avaria = { item: string; descricao: string; valor: string };

export const DIAS_LIMITE = 30;

export function diasDesde(data: string | null | undefined) {
  if (!data) return null;
  const d = new Date(data + "T12:00:00");
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

export function statusVistoria(dias: number | null): "nunca" | "atrasada" | "vencendo" | "em_dia" {
  if (dias === null) return "nunca";
  if (dias > DIAS_LIMITE) return "atrasada";
  if (dias >= DIAS_LIMITE - 5) return "vencendo";
  return "em_dia";
}

export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function agoraHora() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
export function fmtData(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
