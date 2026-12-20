import { describe, expect, it } from "vitest";
import { alertas, filaDeMensagens, promocaoAplica, reembolso, renderizar, valorDaTaxa, type Imovel, type Modelo, type Reserva } from "./hospedagem";

const r = (o: Partial<Reserva> = {}): Reserva => ({ id: "b1", listing_id: "l1", guest_name: "Ana Souza", phone: null, email: null, guests: 2, channel: "airbnb", check_in: "2027-01-10", check_out: "2027-01-13", total: 900, valor_pago: 0, status: "confirmada", ota_code: null, hora_entrada: null, hora_saida: null, guia_token: "tok", created_at: "2027-01-01T10:00:00Z", ...o });
const im: Imovel = { id: "l1", name: "Copa 101", short_name: null, hora_entrada_padrao: "15:00", hora_saida_padrao: "11:00", contrato_fim: null, proprietario: null, guia: { wifi_rede: "Casa", wifi_senha: "123" }, active: true };
const m = (o: Partial<Modelo>): Modelo => ({ id: "m1", nome: "x", gatilho: "antes_entrada", dias: 1, hora: "10:00", canais: [], imoveis: [], texto: "", ativo: true, ordem: 0, ...o });

describe("hospedagem", () => {
  it("troca as variaveis da mensagem", () => {
    expect(renderizar("Oi {primeiro_nome}, {imovel}, {noites} noites, wifi {wifi_rede}/{wifi_senha} {link_guia}", r(), im, "https://app")).toBe("Oi Ana, Copa 101, 3 noites, wifi Casa/123 https://app/h/tok");
  });
  it("fila: atrasada, hoje, proxima e ja enviada", () => {
    const fila = filaDeMensagens([m({ id: "a", gatilho: "antes_entrada", dias: 1 }), m({ id: "b", gatilho: "dia_entrada" }), m({ id: "c", gatilho: "dia_saida" }), m({ id: "d", gatilho: "confirmacao" })], [r()], [{ id: "e", modelo_id: "d", booking_id: "b1", status: "enviada", enviada_em: "" }], "2027-01-10");
    const s = Object.fromEntries(fila.map((f) => [f.modelo.id, f.situacao]));
    expect(s).toEqual({ a: "atrasada", b: "hoje", c: "proxima" });
  });
  it("filtra por canal e ignora canceladas", () => {
    expect(filaDeMensagens([m({ canais: ["booking"] })], [r()], [], "2027-01-09")).toHaveLength(0);
    expect(filaDeMensagens([m({})], [r({ status: "cancelada" })], [], "2027-01-09")).toHaveLength(0);
  });
  it("alertas: pagamento pendente de reserva direta e contrato vencendo", () => {
    const a = alertas({ hoje: "2027-01-08", reservas: [r({ channel: "direto", valor_pago: 300 })], imoveis: [{ ...im, contrato_fim: "2027-02-01" }], tarefas: [], pedidosNovos: 0, avaliacoesSemResposta: 0 });
    expect(a.map((x) => x.titulo)).toEqual(["Pagamento pendente · Ana Souza", "Contrato do proprietário vence em 24 dia(s)"]);
  });
  it("taxas extras", () => {
    expect(valorDaTaxa({ id: "", nome: "", cobranca: "por_hospede_noite", valor: 50, a_partir_hospede: 3, imoveis: [], opcional: false, ativo: true }, 3, 4, 0)).toBe(300);
    expect(valorDaTaxa({ id: "", nome: "", cobranca: "percentual", valor: 5, a_partir_hospede: 0, imoveis: [], opcional: false, ativo: true }, 3, 2, 1000)).toBe(50);
  });
  it("promocoes", () => {
    const base = { id: "", nome: "", desconto_pct: 10, de: null, ate: null, dias: null, min_noites: null, codigo: null, imoveis: [], ativo: true };
    expect(promocaoAplica({ ...base, tipo: "ultima_hora", dias: 3 }, "l1", "2027-01-10", 2, "2027-01-08")).toBe(true);
    expect(promocaoAplica({ ...base, tipo: "antecedencia", dias: 60 }, "l1", "2027-01-10", 2, "2027-01-08")).toBe(false);
    expect(promocaoAplica({ ...base, tipo: "cupom", codigo: "VERAO" }, "l1", "2027-01-10", 2, "2027-01-08", "verao")).toBe(true);
  });
  it("reembolso pela politica", () => {
    const pol = { id: "", nome: "", padrao: true, regras: [{ dias_antes: 30, reembolso_pct: 100 }, { dias_antes: 7, reembolso_pct: 50 }] };
    expect(reembolso(pol, "2027-01-20", "2027-01-05", 1000)).toEqual({ pct: 50, valor: 500 });
    expect(reembolso(pol, "2027-01-20", "2027-01-18", 1000)).toEqual({ pct: 0, valor: 0 });
  });
});
