// Contrato de locação por temporada para reservas diretas (Lei 8.245/1991, arts. 48 a 50).
// O modelo padrão pode ser substituído por cláusulas próprias do cliente; os campos entre chaves são preenchidos pela reserva.
import { diffDays } from "./dates";

export type ModeloContrato = {
  locador_nome: string | null;
  locador_documento: string | null;
  locador_endereco: string | null;
  cidade_foro: string | null;
  clausulas: string | null;
};

export type DadosContrato = {
  reserva: {
    id: string;
    guest_name: string;
    documento: string | null;
    phone: string | null;
    email: string | null;
    guests: number | null;
    check_in: string;
    check_out: string;
    hora_entrada: string | null;
    hora_saida: string | null;
    total: number | null;
    valor_pago: number;
  };
  imovel: { name: string; endereco: string | null; regras: string | null; max_guests: number | null; hora_entrada_padrao: string; hora_saida_padrao: string };
  acompanhantes: { nome: string; documento: string | null }[];
  politica: { nome: string; regras: { dias_antes: number; reembolso_pct: number }[] } | null;
};

export const CLAUSULAS_PADRAO = `1. OBJETO. O LOCADOR cede ao LOCATÁRIO, para uso exclusivamente residencial e por temporada, o imóvel {imovel}, situado em {endereco}, mobiliado e equipado, nas condições descritas neste contrato, nos termos dos artigos 48 a 50 da Lei nº 8.245/1991.

2. PRAZO. A locação vale de {entrada}, a partir das {hora_entrada}, até {saida}, às {hora_saida}, totalizando {noites} noite(s), prazo que não excede 90 dias. Encerrado o prazo, o LOCATÁRIO devolverá o imóvel independentemente de aviso.

3. OCUPAÇÃO. O imóvel será ocupado por no máximo {hospedes} pessoa(s), identificadas neste contrato: {lista_hospedes}. Visitas e hóspedes não listados dependem de autorização prévia do LOCADOR.

4. VALOR E PAGAMENTO. O valor total da locação é de {valor_total}, já incluídas as taxas informadas na reserva. Até a assinatura foram pagos {valor_pago}, restando {saldo}, a ser pago até a data de entrada. Conforme o artigo 49 da Lei nº 8.245/1991, o aluguel da temporada pode ser cobrado antecipadamente, de uma só vez.

5. CANCELAMENTO. {politica_cancelamento}

6. USO DO IMÓVEL. O LOCATÁRIO usará o imóvel com cuidado, respeitando a convenção e o regimento interno do condomínio, a lei do silêncio e as regras da casa: {regras_casa}. É proibido sublocar, ceder ou emprestar o imóvel, realizar festas ou eventos e alterar a disposição dos móveis sem autorização.

7. VISTORIA E DANOS. O imóvel é entregue limpo e em perfeito estado, com os itens do inventário. O LOCATÁRIO responde por danos, falta de itens e multas do condomínio causados por ele, seus acompanhantes ou visitantes, que serão cobrados mediante comprovação.

8. CHAVES E ACESSO. As instruções de acesso serão enviadas antes da entrada. Na saída, o LOCATÁRIO devolverá chaves, controles e cartões conforme orientado; a perda será cobrada pelo custo de reposição.

9. DADOS PESSOAIS. Os dados do LOCATÁRIO e dos acompanhantes serão usados apenas para esta locação, para o cadastro exigido pelo condomínio e pelas autoridades e para obrigações legais, conforme a Lei nº 13.709/2018 (LGPD).

10. FORO. Fica eleito o foro da comarca de {cidade_foro} para dirimir questões deste contrato.`;

const dataBR = (k: string) => {
  const [y, m, d] = k.split("-");
  return `${d}/${m}/${y}`;
};
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function textoPolitica(p: DadosContrato["politica"]): string {
  if (!p || !p.regras.length) return "Em caso de desistência, os valores pagos não serão devolvidos, salvo acordo entre as partes.";
  const faixas = [...p.regras].sort((a, b) => b.dias_antes - a.dias_antes).map((r) => `${r.reembolso_pct}% do valor pago se o cancelamento for feito com ${r.dias_antes} dia(s) ou mais de antecedência da entrada`);
  return `Política "${p.nome}": o LOCATÁRIO recebe de volta ${faixas.join("; ")}. Com prazo menor, não há devolução.`;
}

/** Valores de cada campo {chave} do modelo. */
export function camposContrato(d: DadosContrato, m: ModeloContrato): Record<string, string> {
  const r = d.reserva;
  const total = Number(r.total ?? 0);
  const pago = Number(r.valor_pago ?? 0);
  const pessoas = [`${r.guest_name}${r.documento ? ` (doc. ${r.documento})` : ""}`, ...d.acompanhantes.map((a) => `${a.nome}${a.documento ? ` (doc. ${a.documento})` : ""}`)];
  return {
    imovel: d.imovel.name,
    endereco: d.imovel.endereco || "endereço informado na confirmação da reserva",
    entrada: dataBR(r.check_in),
    saida: dataBR(r.check_out),
    hora_entrada: r.hora_entrada || d.imovel.hora_entrada_padrao || "15:00",
    hora_saida: r.hora_saida || d.imovel.hora_saida_padrao || "11:00",
    noites: String(Math.max(0, diffDays(r.check_in, r.check_out))),
    hospedes: String(Math.max(r.guests ?? 0, pessoas.length, 1)),
    lista_hospedes: pessoas.join("; "),
    valor_total: brl(total),
    valor_pago: brl(pago),
    saldo: brl(Math.max(0, total - pago)),
    politica_cancelamento: textoPolitica(d.politica),
    regras_casa: d.imovel.regras?.trim() || "as informadas no guia do hóspede",
    cidade_foro: m.cidade_foro?.trim() || "do local do imóvel",
    locatario: r.guest_name,
    locador: m.locador_nome?.trim() || "o LOCADOR",
  };
}

export function preencher(texto: string, campos: Record<string, string>): string {
  return texto.replace(/\{(\w+)\}/g, (inteiro, chave: string) => campos[chave] ?? inteiro);
}

export type Contrato = { titulo: string; partes: { locador: string; locatario: string }; clausulas: string[] };

export function montarContrato(d: DadosContrato, m: ModeloContrato): Contrato {
  const c = camposContrato(d, m);
  const r = d.reserva;
  const locador = [m.locador_nome?.trim() || "[nome do locador]", m.locador_documento?.trim() ? `CPF/CNPJ ${m.locador_documento.trim()}` : null, m.locador_endereco?.trim() ? `com endereço em ${m.locador_endereco.trim()}` : null]
    .filter(Boolean)
    .join(", ");
  const locatario = [r.guest_name, r.documento ? `documento ${r.documento}` : null, r.phone ? `telefone ${r.phone}` : null, r.email ? `e-mail ${r.email}` : null].filter(Boolean).join(", ");
  const texto = preencher((m.clausulas?.trim() || CLAUSULAS_PADRAO).replace(/\r/g, ""), c);
  return {
    titulo: "Contrato de locação por temporada",
    partes: { locador, locatario },
    clausulas: texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
  };
}

export const CAMPOS_DISPONIVEIS = ["imovel", "endereco", "entrada", "saida", "hora_entrada", "hora_saida", "noites", "hospedes", "lista_hospedes", "valor_total", "valor_pago", "saldo", "politica_cancelamento", "regras_casa", "cidade_foro", "locatario", "locador"];
