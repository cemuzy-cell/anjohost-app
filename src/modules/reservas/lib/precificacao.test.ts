import { describe, expect, it } from "vitest";
import { aplicarIa, buracos, eventos, feriados, interpretarPrecificacao, mudou, noitesDoFeriado, pascoa, sugerir, type ImovelPreco } from "./precificacao";

const im: ImovelPreco = { id: "a", name: "Apto A", base_price: 300, min_stay: 1 };

describe("calendario", () => {
  it("calcula a Pascoa", () => {
    expect(pascoa(2026)).toBe("2026-04-05");
    expect(pascoa(2027)).toBe("2027-03-28");
  });
  it("Carnaval e Corpus Christi a partir da Pascoa", () => {
    const f = feriados(2027);
    expect(f.find((x) => x.nome === "Sexta-feira Santa")?.data).toBe("2027-03-26");
    expect(f.find((x) => x.nome === "Corpus Christi")?.data).toBe("2027-05-27");
    const ev = eventos("2027-02-01", "2027-02-28");
    expect(ev.get("2027-02-06")?.tipo).toBe("carnaval"); // sabado de carnaval
    expect(ev.get("2027-02-09")?.tipo).toBe("carnaval"); // terca
  });
  it("feriado na segunda estica para sexta a domingo", () => {
    expect(noitesDoFeriado("2027-11-15")).toEqual(["2027-11-12", "2027-11-13", "2027-11-14"]);
  });
  it("Reveillon vence o feriado de 01/01", () => {
    expect(eventos("2026-12-20", "2027-01-05").get("2027-01-01")?.tipo).toBe("reveillon");
  });
});

describe("sugestoes", () => {
  it("fim de semana sobe e pede 2 noites", () => {
    const s = sugerir({ hoje: "2027-03-01", de: "2027-04-16", dias: 1, imoveis: [im], tarifas: [], reservas: [] });
    expect(s[0]?.sugerido).toBe(345);
    expect(s[0]?.estadiaSugerida).toBe(2);
  });
  it("ignora noites ocupadas e fechadas", () => {
    const s = sugerir({
      hoje: "2027-03-01",
      de: "2027-03-10",
      dias: 3,
      imoveis: [im],
      tarifas: [{ listing_id: "a", date: "2027-03-12", price: null, min_stay: null, closed: true }],
      reservas: [{ listing_id: "a", check_in: "2027-03-10", check_out: "2027-03-11", status: "confirmada" }],
    });
    expect(s.map((x) => x.date)).toEqual(["2027-03-11"]);
  });
  it("ultima hora baixa o preco e libera 1 noite", () => {
    const s = sugerir({ hoje: "2027-03-01", de: "2027-03-02", dias: 1, imoveis: [{ ...im, min_stay: 3 }], tarifas: [], reservas: [] });
    expect(s[0]?.sugerido).toBe(255);
    expect(s[0]?.estadiaSugerida).toBe(1);
  });
  it("buraco de 2 noites vira estadia minima 2", () => {
    const rs = [
      { listing_id: "a", check_in: "2027-03-01", check_out: "2027-03-09", status: "confirmada" },
      { listing_id: "a", check_in: "2027-03-11", check_out: "2027-03-15", status: "confirmada" },
    ];
    expect([...buracos("a", rs).keys()]).toEqual(["2027-03-09", "2027-03-10"]);
    const s = sugerir({ hoje: "2027-02-01", de: "2027-03-09", dias: 1, imoveis: [{ ...im, min_stay: 3 }], tarifas: [], reservas: rs });
    expect(s[0]?.estadiaSugerida).toBe(2);
    expect(s[0]?.motivos.join()).toMatch(/Buraco/);
  });
  it("nunca fica abaixo do piso", () => {
    const s = sugerir({
      hoje: "2027-03-01",
      de: "2027-03-02",
      dias: 1,
      imoveis: [im],
      tarifas: [],
      reservas: [],
      regras: { fimDeSemana: 0, feriado: 0, reveillon: 0, carnaval: 0, ocupacaoAlta: 0, ocupacaoMedia: 0, ultimaHora: -90, baixaProcura: 0, buraco: 0, pisoPct: 60 },
    });
    expect(s[0]?.sugerido).toBe(180);
  });
  it("mudou detecta quando nada muda", () => {
    const s = sugerir({ hoje: "2027-03-01", de: "2027-03-17", dias: 1, imoveis: [im], tarifas: [], reservas: [] }); // quarta comum
    expect(s[0]?.sugerido).toBe(300);
    expect(mudou(s[0]!)).toBe(false);
  });
});

describe("IA", () => {
  it("aceita so ajustes de noites validas e respeita o piso", () => {
    const s = sugerir({ hoje: "2027-03-01", de: "2027-03-17", dias: 1, imoveis: [im], tarifas: [], reservas: [] });
    const r = interpretarPrecificacao(
      'ok {"resumo":"x","ajustes":[{"listing_id":"a","date":"2027-03-17","preco":50,"estadia_minima":2,"motivo":"teste"},{"listing_id":"b","date":"2027-03-17","preco":400,"estadia_minima":1,"motivo":"x"}]}',
      s,
      [im],
    );
    expect(r?.ajustes).toHaveLength(1);
    expect(r?.ajustes[0]?.preco).toBe(180);
    const m = aplicarIa(s, r!.ajustes);
    expect(m[0]?.origem).toBe("ia");
    expect(m[0]?.estadiaSugerida).toBe(2);
  });
});

import { aplicarAcrescimos as _acr } from "./precificacao";
describe("acrescimos por periodo", () => {
  it("soma o percentual em cima do sugerido sem acumular", () => {
    const s = { listing_id: "L", date: "2027-02-06", atual: 100, sugerido: 80, estadiaAtual: 1, estadiaSugerida: 3, variacao: 0, motivos: ["Carnaval +60%"], ocupacao: 0, origem: "regras" as const };
    const a = [{ nome: "Carnaval", de: "2027-02-05", ate: "2027-02-09", pct: 50 }];
    const r1 = _acr([s], a);
    expect(r1[0]!.sugerido).toBe(120);
    expect(_acr(r1, a)[0]!.sugerido).toBe(120);
    expect(_acr(r1, [])[0]!.sugerido).toBe(120);
    expect(_acr([{ ...s, date: "2027-02-11" }], a)[0]!.sugerido).toBe(80);
  });
});
