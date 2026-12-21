import { describe, expect, it } from "vitest";
import { interpretarOcorrencia, pedidoOcorrencia } from "./ocorrencias";
import { interpretarAnuncio } from "./anuncio";

describe("ocorrencias", () => {
  it("le o plano e descarta destinos desconhecidos", () => {
    const p = interpretarOcorrencia(
      'texto {"resumo":"r","gravidade":"alta","passos":["a","b"],"prazos":[{"acao":"abrir pedido","prazo":"14 dias"}],"provas":["fotos"],"mensagens":[{"para":"hospede","texto":"oi"},{"para":"x","texto":"y"}],"alerta":""}',
    );
    expect(p?.gravidade).toBe("alta");
    expect(p?.mensagens).toHaveLength(1);
    expect(p?.prazos[0]?.prazo).toBe("14 dias");
  });
  it("sem passos nao vale", () => {
    expect(interpretarOcorrencia('{"passos":[]}')).toBeNull();
    expect(interpretarOcorrencia("nada")).toBeNull();
  });
  it("monta o pedido com a reserva", () => {
    const t = pedidoOcorrencia({ tipo: "dano", descricao: "quebrou a TV", hoje: "2027-01-10", reserva: { hospede: "Ana", check_in: "2027-01-05", check_out: "2027-01-09", total: 900 } });
    expect(t).toMatch(/Dano no imóvel/);
    expect(t).toMatch(/saída 2027-01-09/);
  });
});

describe("anuncio", () => {
  it("corta titulo no limite do Airbnb e valida as fotos", () => {
    const r = interpretarAnuncio(
      JSON.stringify({
        nota: 12,
        titulos: ["Vista mar em Copacabana a um quarteirão da praia com varanda gourmet"],
        descricao: "d",
        fotos: [{ foto: 1, nota: 8, comentario: "boa" }, { foto: 9, nota: 1, comentario: "x" }],
        ordemFotos: [2, 1, 2, 7],
      }),
      "airbnb",
      2,
    );
    expect(r?.nota).toBe(10);
    expect(r!.titulos[0]!.length).toBeLessThanOrEqual(50);
    expect(r?.fotos).toHaveLength(1);
    expect(r?.ordemFotos).toEqual([2, 1]);
  });
});
