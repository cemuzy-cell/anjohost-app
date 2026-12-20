import { describe, expect, it } from "vitest";
import { chave, diferencas, vincular, type GuestyListing, type MemoAcomodacao } from "./guesty-comparar";

const memo = (p: Partial<MemoAcomodacao> = {}): MemoAcomodacao => ({
  id: "m1",
  apelido: "Copa 72",
  guests: "4",
  endereco: "Rua Santa Clara, 98 - apto 208",
  wifi: "WIFI: Silvania\nSENHA: Silvania10#",
  in_out: "15:00 / 11:00",
  link_airbnb: "https://www.airbnb.com.br/rooms/111?x=1",
  fotos: ["a", "b"],
  guesty_id: null,
  ...p,
});
const guesty = (p: Partial<GuestyListing> = {}): GuestyListing => ({
  _id: "g1",
  nickname: "72",
  active: true,
  accommodates: 4,
  address: { street: "Rua Santa Clara, 98", full: "Rua Santa Clara, 98 apartamento 208, Rio de Janeiro" },
  wifiName: "Silvania",
  wifiPassword: "Silvania10#",
  defaultCheckInTime: "15:00",
  defaultCheckOutTime: "11:00",
  integrations: [{ platform: "airbnb2", externalUrl: "https://www.airbnb.com/rooms/111" }],
  pictures: [{}, {}],
  ...p,
});
const campos = (g: Partial<GuestyListing>, m: Partial<MemoAcomodacao> = {}) => diferencas(memo(m), guesty(g)).map((d) => d.campo);

describe("vínculo pelo apelido", () => {
  it("Guesty nickname só com número é Copacabana", () => expect(chave("72")).toBe(chave("Copa 72")));
  it("ignora o sufixo depois do número", () => expect(chave("Copa 147 - SC 02")).toBe("copa 147"));
  it("ignora zero à esquerda", () => expect(chave("Leme 06")).toBe(chave("Leme 6")));
  it("vínculo manual (guesty_id) vence o apelido", () => {
    const r = vincular([memo({ guesty_id: "g2" })], [guesty(), guesty({ _id: "g2", nickname: "Outro 1" })]);
    expect(r[0]!.guesty?._id).toBe("g2");
  });
  it("com apelido repetido na Guesty, o anúncio ativo vence", () => {
    const r = vincular([memo()], [guesty({ _id: "ativo" }), guesty({ _id: "inativo", active: false })]);
    expect(r[0]!.guesty?._id).toBe("ativo");
  });
});

describe("diferenças", () => {
  it("tudo igual não gera alerta", () => expect(campos({})).toEqual([]));
  it("quantidade de fotos diferente", () => expect(campos({ pictures: [{}] })).toEqual(["Fotos"]));
  it("número de hóspedes diferente", () => expect(campos({ accommodates: 3 })).toEqual(["Hóspedes"]));
  it("número do apartamento diferente", () =>
    expect(campos({ address: { street: "Rua Santa Clara, 98", full: "Rua Santa Clara, 98 apartamento 812" } })).toEqual(["Endereço"]));
  it("'nº' e acentos não contam como endereço diferente", () =>
    expect(campos({ address: { street: "Rua da Conceição, 105", full: "Rua da Conceição, 105" } }, { endereco: "Rua da Conceicao nº 105" })).toEqual([]));
  it("senha do Wi-Fi diferente (maiúscula conta)", () => expect(campos({ wifiPassword: "silvania10#" })).toEqual(["Wi-Fi"]));
  it("horário de check-out diferente", () => expect(campos({ defaultCheckOutTime: "12:00" })).toEqual(["Check-in / out"]));
  it("anúncio do Airbnb diferente", () =>
    expect(campos({ integrations: [{ platform: "airbnb2", externalUrl: "https://airbnb.com/rooms/222" }] })).toEqual(["Link Airbnb"]));
  it("anúncio inativo na Guesty", () => expect(campos({ active: false })).toEqual(["Status"]));
});
