import { describe, expect, it } from "vitest";
import { analisar, periodoAnterior, presets, variacao, type ImovelA, type ReservaA } from "./analitica";

const ims: ImovelA[] = [
  { id: "a", name: "Apto A", taxa_limpeza: 100, taxa_adm_pct: 20, active: true },
  { id: "b", name: "Apto B", taxa_limpeza: 0, taxa_adm_pct: 20, active: true },
];
const r = (o: Partial<ReservaA>): ReservaA => ({ id: "r1", listing_id: "a", channel: "direto", check_in: "2027-01-08", check_out: "2027-01-12", total: 500, status: "confirmada", created_at: "2026-12-29T10:00:00Z", ...o });

describe("analisar", () => {
  it("rateia noites dentro do periodo e soma limpeza na entrada", () => {
    // 4 noites de R$100 + limpeza 100; periodo 01-10/01 pega 2 noites e a limpeza
    const a = analisar("2027-01-01", "2027-01-11", "noites", ims, [r({})], [], { direto: 0 });
    expect(a.indicadores.noites).toBe(3); // 08, 09, 10
    expect(a.indicadores.diarias).toBe(300);
    expect(a.indicadores.limpeza).toBe(100);
    expect(a.indicadores.receita).toBe(400);
    expect(a.indicadores.taxaAdm).toBe(60);
    expect(a.indicadores.noitesDisponiveis).toBe(20);
    expect(a.indicadores.ocupacao).toBe(15);
    expect(a.indicadores.diariaMedia).toBe(100);
    expect(a.indicadores.revpar).toBe(15);
    expect(a.indicadores.reservas).toBe(1);
    expect(a.indicadores.antecedenciaMedia).toBe(10);
    expect(a.granularidade).toBe("dia");
    expect(a.serie.find((p) => p.chave === "2027-01-08")?.receita).toBe(200);
  });

  it("base saida conta a reserva inteira na data de saida", () => {
    const a = analisar("2027-01-01", "2027-01-11", "saida", ims, [r({})], [], {});
    expect(a.indicadores.receita).toBe(0);
    const b = analisar("2027-01-11", "2027-01-20", "saida", ims, [r({})], [{ booking_id: "r1", preco: 50 }], {});
    expect(b.indicadores.receita).toBe(550);
    expect(b.indicadores.noites).toBe(4);
    expect(b.porItem.map((x) => x.chave)).toEqual(["Diárias", "Limpeza", "Extras"]);
  });

  it("desconta comissao do canal antes da taxa de administracao e separa canais", () => {
    const a = analisar("2027-01-01", "2027-02-01", "noites", ims, [r({ channel: "booking", total: 1100 })], [], { booking: 10 });
    expect(a.indicadores.diarias).toBe(1000);
    expect(a.indicadores.comissaoCanal).toBe(110);
    expect(a.indicadores.taxaAdm).toBe(180);
    expect(a.porCanal).toEqual([{ chave: "booking", valor: 1100 }]);
  });

  it("conta cancelamentos e ignora nas receitas", () => {
    const a = analisar("2027-01-01", "2027-02-01", "noites", ims, [r({}), r({ id: "r2", status: "cancelada" })], [], {});
    expect(a.indicadores.cancelamentos).toBe(1);
    expect(a.indicadores.taxaCancelamento).toBe(50);
    expect(a.indicadores.reservas).toBe(1);
  });

  it("lista todos os imoveis ativos mesmo sem reserva", () => {
    const a = analisar("2027-01-01", "2027-02-01", "noites", ims, [r({})], [], {});
    expect(a.porImovel.map((l) => l.id)).toEqual(["a", "b"]);
    expect(a.porImovel[1]!.ocupacao).toBe(0);
  });
});

describe("periodos", () => {
  it("periodo anterior tem o mesmo tamanho", () => {
    expect(periodoAnterior("2027-01-11", "2027-01-21")).toEqual({ de: "2027-01-01", ate: "2027-01-11" });
  });
  it("presets do mes", () => {
    const p = Object.fromEntries(presets("2026-12-20").map((x) => [x.id, x])) as Record<"mes" | "mes_ant" | "prox_mes" | "qtd", unknown>;
    expect(p.mes).toMatchObject({ de: "2026-12-01", ate: "2027-01-01" });
    expect(p.mes_ant).toMatchObject({ de: "2026-11-01", ate: "2026-12-01" });
    expect(p.prox_mes).toMatchObject({ de: "2027-01-01", ate: "2027-02-01" });
    expect(p.qtd).toMatchObject({ de: "2026-10-01", ate: "2026-12-21" });
  });
  it("variacao", () => {
    expect(variacao(150, 100)).toBe(50);
    expect(variacao(10, 0)).toBeNull();
  });
});
