import { inteiroExtenso, reaisExtenso, brl } from "./extenso";

export type Bloco =
  | { k: "sec"; n: number; t: string }
  | { k: "p"; t: string; indent?: boolean }
  | { k: "box"; t: string }
  | { k: "kv"; rows: [string, string][] }
  | { k: "stats"; items: [string, string][] }
  | { k: "date"; t: string }
  | { k: "sign"; left: [string, string]; right: [string, string] };

export type Documento = { titulo: string; subtitulo: string; blocos: Bloco[]; arquivo: string };

export const ANJOHOST = {
  razao: "ANJO HOST CONSULTORIA LTDA",
  cnpj: "[CNPJ em emissão]",
  creciJ: "[CRECI-J a definir]",
  rep: "Carlos Eduardo Batista Muzy de Souza",
  creci: "083801",
  sede: "[endereço da sede a definir]",
  rodape: "Anjo Host Consultoria · anjohost.com.br",
};

const L = "________________________________";
const v = (s: string | undefined, blank = L) => (s && s.trim() ? s.trim() : blank);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function dataExtenso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "Rio de Janeiro, ______ de ____________________ de ______";
  return `Rio de Janeiro, ${d} de ${MESES[m - 1]} de ${y}.`;
}
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");

// ---------------- Administração temporada ----------------

export type Plano = "15" | "20" | "25" | "20b";
export const PLANOS: { value: Plano; label: string }[] = [
  { value: "15", label: "Plano 15% (imóvel novo, short stay liberado)" },
  { value: "20", label: "Plano 20%" },
  { value: "25", label: "Plano 25%" },
  { value: "20b", label: "20% com benefícios do 25%" },
];

export function planoRegras(p: Plano) {
  const comissao = p === "15" ? 15 : p === "25" ? 25 : 20;
  const beneficios = p === "25" || p === "20b";
  return { comissao, repasse: 100 - comissao, beneficios, imovelNovo: p === "15" };
}

export type TemporadaDados = {
  plano: Plano;
  nome: string; email: string; rg: string; cpf: string; endereco: string;
  imovel: string; vigenciaAte: string; pagamento: string; data: string;
  pj?: boolean; representante?: string; repCpf?: string;
};

export function contratoTemporada(d: TemporadaDados): Documento {
  const r = planoRegras(d.plano);
  const pct = (n: number) => `${n}% (${inteiroExtenso(n)} por cento)`;
  const b: Bloco[] = [];
  b.push({ k: "sec", n: 1, t: "QUALIFICAÇÃO DAS PARTES" });
  b.push({ k: "p", t: "**ADMINISTRADORA**" });
  b.push({ k: "p", t: `**${ANJOHOST.razao}** — CNPJ ${ANJOHOST.cnpj} · CRECI-J ${ANJOHOST.creciJ}\nRepresentada pelo sócio-diretor ${ANJOHOST.rep}, CRECI-RJ ${ANJOHOST.creci}\n${ANJOHOST.sede}` });
  b.push({ k: "p", t: "**PROPRIETÁRIO(A)**" });
  b.push({ k: "kv", rows: [
    ["Nome", v(d.nome) + (d.email.trim() ? ` · E-mail: ${d.email.trim()}` : "")],
    ...(d.pj
      ? [["CNPJ", v(d.cpf)], ["Representante", `${v(d.representante ?? "")} · CPF ${v(d.repCpf ?? "")}`], ["Sede", v(d.endereco)]] as [string, string][]
      : [["RG", v(d.rg)], ["CPF", v(d.cpf)], ["Endereço", v(d.endereco)]] as [string, string][]),
  ] });

  b.push({ k: "sec", n: 2, t: "DAS PROPRIEDADES A SEREM ADMINISTRADAS" });
  b.push({ k: "p", t: "O presente Contrato tem por objeto a prestação de serviços e gestão de locação em plataformas de aluguel, de forma direta através dos próprios canais de venda, da(s) propriedade(s) imobiliária(s) a seguir:" });
  b.push({ k: "kv", rows: [["Imóvel", v(d.imovel)]] });
  b.push({ k: "p", t: "A ADMINISTRADORA automatiza o serviço de criação e gestão do anúncio do Imóvel em múltiplos websites de locação, atuando como gestora e intermediária na relação PROPRIETÁRIO–HÓSPEDES/USUÁRIOS, e prestando os serviços previstos neste contrato conforme cláusulas a seguir." });

  b.push({ k: "sec", n: 3, t: "DA ACEITAÇÃO E ENTENDIMENTO" });
  b.push({ k: "p", indent: true, t: r.beneficios
    ? "a) Este contrato será realizado pelo prazo de 90 dias, prorrogáveis por igual período, podendo ser cancelado de acordo com os termos previstos neste instrumento, não passíveis de multa em caso de rescisão por ambas as partes, sendo necessária apenas prévia comunicação clara do desinteresse na continuidade do serviço e que sejam evitados eventuais prejuízos com cancelamento de reservas."
    : `a) Este contrato terá vigência até ${v(d.vigenciaAte, "____/____/______")}. Em caso de rescisão antecipada imotivada pelo PROPRIETÁRIO, será devida multa de até 10 (dez) vezes a diária-base projetada do Imóvel, calculada pro rata em função do tempo de contrato já decorrido e do tempo restante até o termo final — quanto maior o período remanescente, maior a proporção da multa —, sem prejuízo do repasse das penalidades de cancelamento de reservas já confirmadas.` });
  [
    "b) O PROPRIETÁRIO terá acesso à plataforma Painel do Proprietário, onde será possível acompanhar em tempo real as reservas presentes e futuras, assim como visualizar valores contidos nelas.",
    "c) O Painel do Proprietário destina-se ao mero acompanhamento das reservas, não gerando valor final de repasse. O valor final será formalizado em prestação de contas e enviado ao PROPRIETÁRIO até o dia 10 (dez) de cada mês. O PROPRIETÁRIO declara ciência de que podem ocorrer divergências de valores entre o channel manager (gerenciador de canais) e as OTAs (plataformas de reserva), e que penalidades, reembolsos, multas e taxas de cancelamento pagas pelos hóspedes, cancelamentos de reservas e a competência de repasse de cada plataforma podem afetar os valores exibidos no portal, para mais ou para menos, prevalecendo sempre a prestação de contas formalizada.",
    "d) É conferida, na hipótese da locação por temporada, ao PROPRIETÁRIO a faculdade de bloquear o calendário referente ao(s) seu(s) Imóvel(is) na Plataforma no período em que desejar não receber Usuários, para utilização própria; contudo, fica ciente de que tal bloqueio somente poderá ser realizado caso o Imóvel ainda não tenha sido locado para tal período, devendo ser prontamente informado à ADMINISTRADORA. Decorrido o bloqueio, a ADMINISTRADORA procederá à limpeza do Imóvel, sendo devida pelo PROPRIETÁRIO a respectiva taxa de limpeza, a ser deduzida dos montantes a serem repassados.",
    "e) O PROPRIETÁRIO poderá realizar visitas ao Imóvel ou agendar visitas de terceiros, desde que o Imóvel não esteja ocupado. A visita deverá ser notificada com antecedência mínima de 48 horas à ADMINISTRADORA, estando sujeito a multa de R$ 500,00 (quinhentos reais) por dia em que utilizar o Imóvel ou simplesmente acessá-lo sem aviso prévio, devendo ainda arcar com a taxa de limpeza a cada utilização, ficando a ADMINISTRADORA autorizada a descontar esses valores do próximo repasse.",
    "f) Fica vedado ao PROPRIETÁRIO fornecer senha de acesso ou conceder acesso ao apartamento a qualquer pessoa que porventura se declare hóspede, sendo essa atribuição única e exclusiva da ADMINISTRADORA.",
    "g) É conferido à ADMINISTRADORA cobrar taxa de limpeza diretamente do hóspede no ato da reserva, no valor por ela determinado, a ser reajustado a qualquer tempo conforme entender necessário.",
  ].forEach((t) => b.push({ k: "p", indent: true, t }));
  if (!r.beneficios) b.push({ k: "box", t: "**Réveillon e Carnaval:** o Imóvel deverá permanecer obrigatoriamente disponível para locação pela ADMINISTRADORA nos períodos de Réveillon e de Carnaval, sendo vedado ao PROPRIETÁRIO o bloqueio do calendário para uso próprio nesses períodos. O descumprimento sujeita o PROPRIETÁRIO à multa prevista na cláusula 3.a." });

  b.push({ k: "sec", n: 4, t: "SERVIÇOS" });
  b.push({ k: "p", t: "A ADMINISTRADORA se compromete a prestar os serviços abaixo descritos, de acordo com os seguintes termos e condições:" });
  [
    "a) Criar, promover e administrar anúncios por meio dos canais (websites de locação) que a ADMINISTRADORA julgar relevantes e adequados ao perfil do PROPRIETÁRIO. Caberá unicamente à ADMINISTRADORA definir a quantidade de websites em que cada Imóvel será anunciado, podendo livremente adicionar ou excluir canais, a seu critério, bem como definir o período durante o qual será possível realizar visitas e locações no Imóvel.",
    "b) A ADMINISTRADORA terá autonomia para precificar os valores locatícios no modelo de temporada com base em indicadores de mercado específicos de cada Imóvel, gerenciando, por meio de ferramenta de calendário sincronizado, os anúncios em múltiplos websites. Na implantação do apartamento, poderão ser discutidos entre as partes um preço-base e um preço mínimo de diária; tais valores, contudo, deverão ser validados pela ADMINISTRADORA como compatíveis com a realidade do mercado, permanecendo com esta a gestão dinâmica da precificação dentro dos parâmetros acordados.",
    "c) Fica facultado à ADMINISTRADORA recusar determinados Usuários/Hóspedes sem explanar os motivos, visando garantir a segurança e o pleno funcionamento de seus serviços.",
    "d) A ADMINISTRADORA se propõe a preparar o Imóvel para a chegada do Usuário, certificando-se de que esteja limpo e com os utensílios necessários e adequados para a quantidade de Usuários que irá receber, inclusive itens de cama, banho e higiene.",
    "e) A ADMINISTRADORA é responsável por autorizar a entrada do Usuário na portaria do edifício, pelo envio do código de acesso à fechadura eletrônica e por transmitir todas as informações necessárias para a correta utilização do Imóvel.",
    "f) A ADMINISTRADORA se compromete a vistoriar o Imóvel, de maneira superficial, após a saída do Usuário, verificando eventuais avarias e objetos quebrados de maior valor, fazendo os devidos reparos e reposições por danos causados.",
    "g) A ADMINISTRADORA se compromete a repor utensílios iniciais do apartamento, como pratos, talheres, copos, taças e outros utensílios básicos, a escolha da administradora.",
    "h) A ADMINISTRADORA é responsável pelos danos causados por seus prepostos ou terceiros por ela contratados ao Imóvel e aos móveis e utensílios que o guarnecem, no cumprimento do objeto contratual, conforme art. 932, III, e art. 933 do Código Civil.",
    "i) A ADMINISTRADORA não se responsabiliza pelo desgaste de uso dos móveis, eletrodomésticos e utensílios, nem por pequenos danos causados ao longo do tempo pelo uso da mobília, pintura e equipamentos que guarnecem o Imóvel — estes sujeitos a quebra involuntária ou deterioração.",
    "j) A ADMINISTRADORA poderá, a seu critério, realizar vistorias preventivas no Imóvel a fim de que continue apto às operações de locação de temporada, bem como terá autonomia para direcionar esforços para manutenções corretivas e outros serviços prediais, visando mantê-lo em bom estado de conservação e uso, seja antes, durante ou após quaisquer locações. A mão de obra contratada — própria ou terceirizada — e os custos de reposição de peças e materiais serão repassados ao PROPRIETÁRIO com detalhamento dos serviços, fotos, recibos, notas fiscais ou demais comprovantes.",
    "k) A ADMINISTRADORA compromete-se a garantir manutenção preventiva e reparos para que as acomodações estejam em boas condições de funcionamento. Os serviços de manutenção têm como objetivo demandas de baixa e média complexidade — troca de lâmpadas, reposição de itens, pequenos reparos em mobília, hidráulica, cortinas, paredes, chuveiros e outros serviços de resolução emergencial e manutenção patrimonial. Não estão previstas manutenções de alta complexidade, como qualquer tipo de reforma civil, elétrica, hidráulica ou pintura externa/interna.",
  ].forEach((t) => b.push({ k: "p", indent: true, t }));
  b.push({ k: "box", t: "**Reparos emergenciais:** a ADMINISTRADORA tem autonomia para realizar reparos emergenciais de até R$ 500,00 (quinhentos reais) por ocorrência, com posterior repasse ao PROPRIETÁRIO acompanhado de comprovantes. Reparos acima de R$ 500,00 dependem de autorização formal e prévia do PROPRIETÁRIO, por escrito (e-mail ou WhatsApp), salvo risco iminente à segurança dos ocupantes ou de dano maior ao Imóvel." });

  b.push({ k: "sec", n: 5, t: "SERVIÇOS ADICIONAIS INCLUSOS" });
  b.push({ k: "p", t: r.beneficios
    ? "Manutenção preventiva de ar-condicionado · Desobstrução preventiva de ralos e sifões · Seguro EasyCover para pequenos danos e incêndios."
    : "Seguro EasyCover para pequenos danos e incêndios." });

  b.push({ k: "sec", n: 6, t: "OBRIGAÇÕES ADICIONAIS DA ADMINISTRADORA" });
  [
    "a) Disponibilizar a prestação de contas e as transferências de valores até o 10º dia corrido do mês seguinte ao PROPRIETÁRIO, contendo relatório financeiro com receitas e despesas.",
    "b) Zelar pelo Imóvel do PROPRIETÁRIO, de modo a evitar danos causados por seus prepostos ou terceiros.",
    "c) Cobrar dos Usuários eventuais danos, multas e custos de reparo decorrentes das locações de temporada; na ausência de sucesso dessa cobrança, arcará com os respectivos custos.",
  ].forEach((t) => b.push({ k: "p", indent: true, t }));

  b.push({ k: "sec", n: 7, t: "DECLARAÇÕES E OBRIGAÇÕES DO PROPRIETÁRIO" });
  b.push({ k: "p", t: "Ao assinar o presente contrato, o PROPRIETÁRIO presta as seguintes declarações à ADMINISTRADORA, as quais garante serem verdadeiras neste momento e durante todo o prazo de vigência:" });
  const decl = [
    "• Declara ter plena capacidade jurídica para celebrar acordos e praticar quaisquer atos da vida civil.",
    "• Declara e garante que é o legítimo titular do Imóvel, possuindo título bom, válido e negociável e a posse pacífica do Imóvel, ou o locatário do Imóvel por meio de contrato em que a sublocação, a qualquer título, é expressa e previamente autorizada, e que o Imóvel se encontra livre e desembaraçado de todo e qualquer ônus, incluindo hipotecas, penhoras, arrestos, garantias, arrendamentos, gravames, servidões, licenças, avenças, condições, restrições, opções ou qualquer contrato que conceda os direitos ou obrigações anteriormente descritos, possuindo todos os alvarás, licenças e permissões necessários ou exigidos por lei para sua ocupação e exploração.",
    "• Declara e garante que entrega o Imóvel em condições seguras de uso e habitabilidade, com as instalações elétricas e hidráulicas em pleno e regular funcionamento, sem vícios ocultos de seu conhecimento, respondendo por danos decorrentes de problemas preexistentes à entrega e não informados à ADMINISTRADORA.",
    "• Declara e confirma que os dados fornecidos em seu cadastro — nome completo, endereço, CPF, RG e demais dados — bem como as informações prestadas sobre o Imóvel são corretos, exatos e atualizados, juntamente com cópia destes documentos.",
    "• Declara ter conhecimento de que não poderá acessar o Imóvel durante o período em que estiver locado para Usuários — seja acessando diretamente com senha, chave, tag ou cartão, seja batendo à porta ou tocando a campainha com Usuário dentro; qualquer interação com o Imóvel, por mínima que seja, sem anuência prévia da ADMINISTRADORA, sujeita-o à multa de R$ 1.000,00 (mil reais) por infração.",
    "• Declara que, enquanto sua relação com a ADMINISTRADORA estiver vigente, não praticará qualquer atividade que possa prejudicar ou interromper a prestação dos serviços aqui prevista.",
  ];
  if (r.imovelNovo) decl.push("• Declara e garante que o Imóvel é apartamento recém-entregue pela construtora, integrante de empreendimento em que a locação por temporada (short stay) é permitida/aprovada em convenção, sendo esta declaração condição essencial para a comissão reduzida de 15% (quinze por cento) prevista neste contrato; constatada sua inveracidade, a comissão será ajustada ao plano regular, com efeitos desde o início da vigência.");
  decl.forEach((t) => b.push({ k: "p", indent: true, t }));
  b.push({ k: "p", t: "São ainda obrigações do PROPRIETÁRIO:" });
  [
    "a) Realizar o pagamento das contas de concessionárias de serviços públicos relativas ao Imóvel (IPTU, luz, água e afins), bem como de TV a cabo e internet. Caso qualquer desses serviços seja interrompido por falta de pagamento e isso cause o cancelamento de reservas e/ou o pagamento de multas ao Usuário, tais custos serão arcados integralmente pelo PROPRIETÁRIO.",
    "b) Notificar o condomínio no qual está localizado o Imóvel, informando que a ADMINISTRADORA irá administrar e gerir o Imóvel, podendo inclusive locá-lo a terceiros de acordo com este instrumento.",
    "c) Informar sobre quaisquer mudanças na convenção do condomínio que possam afetar as locações por temporada.",
    "d) Retirar previamente do Imóvel quaisquer itens frágeis, caros, sentimentais e/ou insubstituíveis, além de itens considerados inapropriados à locação, segundo critérios da ADMINISTRADORA.",
    "e) Conferir à ADMINISTRADORA exclusividade para a locação do Imóvel, sendo-lhe vedado ofertá-lo por outros canais, sob pena de responder pelas perdas e danos a que der causa.",
    "f) Caso algum inquilino no modelo de temporada cause multa condominial, comunicar por e-mail à ADMINISTRADORA em até 5 dias corridos, a fim de que ela possa pleitear a cobrança dos valores; sem essas informações, a ADMINISTRADORA não se responsabiliza pelo acionamento do inquilino/seguro.",
    "g) Em caso de cancelamento de reservas decorrente de distrato deste contrato ou de outra conduta deliberada do PROPRIETÁRIO que gere multas, penalidades ou indenizações perante hóspedes ou plataformas, tais valores serão integralmente repassados ao PROPRIETÁRIO, podendo ser deduzidos dos repasses ou cobrados diretamente. Havendo qualquer desdobramento judicial ou extrajudicial decorrente de tais cancelamentos, o PROPRIETÁRIO responderá solidariamente, ficando a ADMINISTRADORA autorizada a promover sua denunciação da lide ou chamamento ao processo, nos termos da legislação processual.",
  ].forEach((t) => b.push({ k: "p", indent: true, t }));

  b.push({ k: "sec", n: 8, t: "COMISSÃO E REPASSE DE ALUGUÉIS" });
  b.push({ k: "stats", items: [[`${r.comissao}%`, "comissão da Administradora"], [`${r.repasse}%`, "repasse ao Proprietário"], ["Dia 10", "repasse mensal até o dia 10 do mês subsequente"]] });
  [
    `a) Sobre os valores de reservas feitas pelas plataformas ou aluguéis diretos será feita a segregação do comissionamento: ${pct(r.comissao)} para a ADMINISTRADORA e ${pct(r.repasse)} para o PROPRIETÁRIO, com repasses mensais até o dia 10 (dez) do mês subsequente. Reservas de dezembro serão repassadas em janeiro do ano seguinte.`,
    `b) Os valores devidos ao PROPRIETÁRIO serão pagos por transferência bancária ou PIX: ${v(d.pagamento)}. O PROPRIETÁRIO autoriza que todos os pagamentos referentes às locações intermediadas pela ADMINISTRADORA sejam transferidos na conta indicada.`,
    "c) O atraso no repasse ao PROPRIETÁRIO somente será admitido nas hipóteses de crise financeira abrangente que comprometa o sistema de pagamentos, ou de problemas técnicos nos repasses das plataformas/OTAs (Airbnb, Booking.com e afins) em que a ADMINISTRADORA comprovadamente não tenha recebido os valores das reservas. Nessas hipóteses, o repasse será efetuado imediatamente após a regularização do recebimento, sem qualquer penalidade à ADMINISTRADORA.",
    "d) Ocorrendo atraso no repasse por motivos imputáveis à ADMINISTRADORA, fora das hipóteses acima, o PROPRIETÁRIO fará jus ao valor devido acrescido de multa moratória de 2% (dois por cento) sobre o valor em atraso, juros de mora de 1% (um por cento) ao mês, calculados pro rata die, e correção monetária pelo IPCA/IBGE (ou índice que vier a substituí-lo), na forma da Lei nº 8.245/91 (Lei do Inquilinato).",
  ].forEach((t) => b.push({ k: "p", indent: true, t }));
  b.push({ k: "date", t: dataExtenso(d.data) });
  b.push({ k: "sign", left: [d.nome.trim() || "PROPRIETÁRIO(A)", d.pj ? `CNPJ ${d.cpf.trim()}${d.representante?.trim() ? ` · p/ ${d.representante.trim()}` : ""}` : d.cpf.trim() ? `Proprietário(a) · CPF ${d.cpf.trim()}` : "Proprietário(a) · Nome e CPF"], right: [ANJOHOST.razao, `${ANJOHOST.rep} · CRECI-RJ ${ANJOHOST.creci}`] });

  return {
    titulo: "CONTRATO DE ADMINISTRAÇÃO DE IMÓVEL RESIDENCIAL",
    subtitulo: r.beneficios ? "Locação por Temporada" : `Locação por Temporada — Plano ${r.comissao}%`,
    blocos: b,
    arquivo: `ANJOHOST_Contrato_${slug(d.nome || "temporada")}.pdf`,
  };
}

// ---------------- Autorização de venda ----------------

export type VendaDados = {
  nome: string; estadoCivil: string; rg: string; rgOrgao: string; cpf: string; email: string; residencia: string;
  imovel: string; matricula: string; iptu: string; preco: string; comissao: string; prazo: string; data: string;
  pj?: boolean; representante?: string; repCpf?: string;
};

export function autorizacaoVenda(d: VendaDados): Documento {
  const preco = Number(d.preco.replace(/\./g, "").replace(",", "."));
  const com = Number(d.comissao.replace(",", ".")) || 5;
  const prazo = Number(d.prazo) || 90;
  const precoTxt = preco > 0 ? `${brl(preco)} (${reaisExtenso(preco)})` : "R$ ________________";
  const qual = d.pj ? [
    `**PROPRIETÁRIA (AUTORIZANTE):** ${v(d.nome).toUpperCase()}`,
    `pessoa jurídica inscrita no CNPJ sob o nº ${v(d.cpf)}`,
    `com sede em ${v(d.residencia, "________________________________________")}`,
    d.email.trim() && `e-mail ${d.email.trim()}`,
    `neste ato representada por ${v(d.representante ?? "")}, inscrito(a) no CPF sob o nº ${v(d.repCpf ?? "")}`,
  ].filter(Boolean).join(", ") + "." : [
    `**PROPRIETÁRIO(A) (AUTORIZANTE):** ${v(d.nome).toUpperCase()}`,
    d.estadoCivil.trim(),
    d.rg.trim() && `portador(a) da carteira de identidade nº ${d.rg.trim()}${d.rgOrgao.trim() ? `, expedida pelo ${d.rgOrgao.trim()}` : ""}`,
    `inscrito(a) no CPF sob o nº ${v(d.cpf)}`,
    d.email.trim() && `e-mail ${d.email.trim()}`,
    `residente e domiciliado(a) em ${v(d.residencia, "________________________________________")}`,
  ].filter(Boolean).join(", ") + ".";
  const b: Bloco[] = [
    { k: "sec", n: 1, t: "QUALIFICAÇÃO DAS PARTES" },
    { k: "p", t: qual },
    { k: "p", t: `**CORRETORA (AUTORIZADA):** ${ANJOHOST.razao}, inscrita no CNPJ sob o nº ${ANJOHOST.cnpj}, CRECI-J ${ANJOHOST.creciJ}, com sede em ${ANJOHOST.sede}, neste ato representada por seu sócio-diretor ${ANJOHOST.rep}, CRECI-RJ ${ANJOHOST.creci}.` },
    { k: "sec", n: 2, t: "DO IMÓVEL" },
    { k: "p", t: "O(A) PROPRIETÁRIO(A) autoriza a CORRETORA a promover a venda do seguinte imóvel de sua propriedade:" },
    { k: "kv", rows: [["Endereço", v(d.imovel)], ["Matrícula", v(d.matricula)], ["Inscrição de IPTU", v(d.iptu)]] },
    { k: "sec", n: 3, t: "DO PREÇO E DAS CONDIÇÕES" },
    { k: "p", t: `O imóvel será ofertado pelo preço de ${precoTxt}, admitidas propostas que serão sempre submetidas à aprovação do(a) PROPRIETÁRIO(A), a quem cabe a decisão final sobre preço, forma de pagamento e aceitação de financiamento bancário, FGTS ou permuta.` },
    { k: "sec", n: 4, t: "DA COMISSÃO" },
    { k: "p", t: `Pela intermediação, o(a) PROPRIETÁRIO(A) pagará à CORRETORA comissão de ${com}% (${inteiroExtenso(com)} por cento) sobre o valor total da venda, a ser paga integralmente no ato da lavratura da escritura pública de compra e venda.` },
    { k: "p", t: "A comissão também será devida se a venda for realizada, durante a vigência desta autorização ou em até 180 (cento e oitenta) dias após o seu término, a comprador apresentado pela CORRETORA, ainda que concluída diretamente pelo(a) PROPRIETÁRIO(A) ou por intermédio de terceiros (arts. 725 a 727 do Código Civil)." },
    { k: "p", t: "O percentual da comissão poderá ser reduzido mediante acordo entre as partes, formalizado por escrito, quando necessário para viabilizar a conclusão de uma negociação de venda." },
    { k: "sec", n: 5, t: "DO PRAZO E DA NÃO EXCLUSIVIDADE" },
    { k: "p", t: `Esta autorização é concedida sem exclusividade, pelo prazo de ${prazo} (${inteiroExtenso(prazo)}) dias a contar da assinatura, prorrogável automaticamente por igual período, salvo manifestação contrária de qualquer das partes, por escrito, com antecedência mínima de 15 (quinze) dias. O(A) PROPRIETÁRIO(A) poderá ofertar o imóvel diretamente ou por outros intermediários, permanecendo devida a comissão à CORRETORA sempre que a venda for concluída com comprador por ela apresentado, nos termos da cláusula 4.` },
    { k: "sec", n: 6, t: "DAS OBRIGAÇÕES DAS PARTES" },
    { k: "p", indent: true, t: "a) A CORRETORA fica autorizada a anunciar o imóvel em portais, redes sociais e demais canais, produzir fotos e vídeos, instalar placa quando permitido pelo condomínio e realizar visitas previamente agendadas com o(a) PROPRIETÁRIO(A)." },
    { k: "p", indent: true, t: "b) A CORRETORA prestará assessoria na negociação, na análise da documentação e no acompanhamento até a escritura, mantendo o(a) PROPRIETÁRIO(A) informado(a) sobre as propostas recebidas." },
    { k: "p", indent: true, t: "c) O(A) PROPRIETÁRIO(A) declara ser legítimo(a) proprietário(a) do imóvel, que se encontra livre e desembaraçado de ônus, dívidas de condomínio e IPTU, comprometendo-se a fornecer as certidões e documentos necessários à venda." },
    { k: "p", indent: true, t: "d) O(A) PROPRIETÁRIO(A) autoriza o tratamento de seus dados pessoais exclusivamente para a finalidade desta intermediação, nos termos da Lei nº 13.709/2018 (LGPD)." },
    { k: "sec", n: 7, t: "DO FORO" },
    { k: "p", t: "Fica eleito o foro da Comarca da Capital do Estado do Rio de Janeiro para dirimir quaisquer questões oriundas desta autorização. As partes admitem a assinatura deste instrumento por meio eletrônico, com plena validade jurídica." },
    { k: "date", t: dataExtenso(d.data) },
    { k: "sign", left: [d.nome.trim().toUpperCase() || "PROPRIETÁRIO(A)", d.pj ? `CNPJ ${d.cpf.trim()}${d.representante?.trim() ? ` · p/ ${d.representante.trim()}` : ""}` : d.cpf.trim() ? `Proprietário(a) · CPF ${d.cpf.trim()}` : "Proprietário(a)"], right: [ANJOHOST.razao, `${ANJOHOST.rep} · CRECI-RJ ${ANJOHOST.creci}`] },
  ];
  return {
    titulo: "Autorização de Venda de Imóvel",
    subtitulo: `Intermediação imobiliária · Comissão de ${com}%`,
    blocos: b,
    arquivo: `AnjoHost_Autorizacao_Venda_${slug(d.nome || "imovel")}.pdf`,
  };
}
