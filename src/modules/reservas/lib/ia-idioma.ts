// Idioma dos textos que a IA escreve para a equipe (resumos, observacoes, anuncios).
// Respostas ao hospede continuam no idioma do proprio hospede.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = any;

export type IdiomaIa = { idioma: "pt" | "es" | "en"; pais: string };

/** Idioma e pais do cliente atual (ah_clientes), lidos pelo meu_acesso. */
export async function idiomaDoCliente(db: Q): Promise<IdiomaIa> {
  try {
    const { data } = await db.rpc("meu_acesso");
    const idioma = data?.idioma === "es" ? "es" : data?.idioma === "en" ? "en" : "pt";
    return { idioma, pais: String(data?.pais ?? "BR") };
  } catch {
    return { idioma: "pt", pais: "BR" };
  }
}

const NOME_PAIS: Record<string, string> = { MX: "México", CO: "Colômbia", AR: "Argentina", CL: "Chile", UY: "Uruguai", PE: "Peru", PT: "Portugal", ES: "Espanha", AE: "Emirados Árabes Unidos", SA: "Arábia Saudita", QA: "Catar", AO: "Angola", CV: "Cabo Verde" };

/** Ajusta as instrucoes da IA para clientes em espanhol. Para clientes em portugues, devolve igual. */
export function paraIdioma(instrucoes: string, i: IdiomaIa): string {
  if (i.pais === "BR" && i.idioma === "pt") return instrucoes;
  const pais = NOME_PAIS[i.pais];
  const lingua =
    i.idioma === "es" ? (i.pais === "ES" ? "espanhol da Espanha" : "espanhol latino-americano")
    : i.idioma === "en" ? "inglês"
    : i.pais === "PT" ? "português de Portugal" : "português";
  const curta = i.idioma === "es" ? "espanhol" : i.idioma === "en" ? "inglês" : lingua;
  const ajustado = instrucoes
    .replace(/em português do Brasil/g, `em ${lingua}`)
    .replace(/em português/g, `em ${curta}`)
    .replace(/\(português se não houver comentário\)/g, `(${curta} se não houver comentário)`)
    .replace(/Decolar/g, "Despegar");
  return (
    ajustado +
    "\n\nIMPORTANTE: este cliente opera " +
    (pais ? `em ${pais}` : "fora do Brasil") +
    `. Escreva em ${lingua} tudo o que for para a equipe ou para anúncios (resumos, observações, assuntos, títulos, descrições, motivos). ` +
    "Use a moeda e os costumes locais; não cite leis, feriados ou plataformas exclusivas do Brasil. Mensagens ao hóspede seguem o idioma do hóspede."
  );
}
