import { describe, expect, it } from "vitest";
import { assignKeys, lineFromRow, monthFromTitle, rowFromLine, toIsoDate, usualPrice } from "../sheets";

describe("planilha de faturamento", () => {
  it("lê o mês pelo título da planilha", () => {
    expect(monthFromTitle("FATURAMENTO OUTUBRO-2026")).toBe("2026-10");
    expect(monthFromTitle("Faturamento março 2027")).toBe("2027-03");
  });

  it("converte datas da planilha", () => {
    expect(toIsoDate(46325)).toBe("2026-10-30");
    expect(toIsoDate("05/10/2026")).toBe("2026-10-05");
  });

  it("linha com limpeza vira limpeza com o valor da planilha e guarda os extras", () => {
    const l = lineFromRow(["05/10/2026", "VISCONDE", 169, "", 50, "", 18, ""]);
    expect(l).toMatchObject({ type: "Check-out", price: 169, extras: { enxoval_extra: 50, lavanderia: 18 } });
  });

  it("linha só com repasse vira Repasse com o valor do repasse", () => {
    expect(lineFromRow([46296, "ARISTIDES", 0, 84.5, "", "", "", ""])).toMatchObject({ type: "Repasse", price: 84.5 });
  });

  it("linha só com enxoval vira entrega de enxoval sem valor de limpeza", () => {
    expect(lineFromRow(["05/10/2026", "PJ", 0, "", 50])).toMatchObject({ type: "Entrega de enxoval", price: 0, extras: { enxoval_extra: 50 } });
  });

  it("repasse volta para a coluna de repasse", () => {
    const row = rowFromLine({ date: "2026-10-01", unit: "AR2", type: "Repasse", price: 84.5, extras: {} });
    expect(row.slice(1, 4)).toEqual(["AR2", 0, 84.5]);
  });

  it("mesma unidade no mesmo dia recebe chaves diferentes", () => {
    const k = assignKeys([{ date: "2026-10-04", unit: "NS" }, { date: "2026-10-04", unit: "ns " }]);
    expect(k.map((x) => x.key)).toEqual(["sheet:2026-10-04:0", "sheet:2026-10-04:1"]);
  });

  it("preço próprio é o valor de limpeza mais comum da unidade", () => {
    const l = (price: number, type = "Check-out") => ({ date: "2026-10-01", unit: "X", type, price, extras: {} });
    expect(usualPrice([l(350), l(350), l(169), l(175, "Repasse")])).toBe(350);
  });
});
