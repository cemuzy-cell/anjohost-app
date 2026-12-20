import { describe, expect, it } from "vitest";
import { escolherCapa } from "./anuncio-media";

describe("foto de capa", () => {
  it("coloca a foto escolhida primeiro sem perder as demais", () => {
    expect(escolherCapa(["sala.jpg", "quarto.jpg", "vista.jpg"], "vista.jpg"))
      .toEqual(["vista.jpg", "sala.jpg", "quarto.jpg"]);
  });
  it("não adiciona uma foto que não pertence ao imóvel", () => {
    expect(escolherCapa(["sala.jpg"], "outro.jpg")).toEqual(["sala.jpg"]);
  });
});