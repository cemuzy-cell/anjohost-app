import { describe, expect, it } from "vitest";
import { reaisExtenso } from "./extenso";

describe("reaisExtenso", () => {
  it("280 mil", () => expect(reaisExtenso(280000)).toBe("duzentos e oitenta mil reais"));
  it("1.250.000", () => expect(reaisExtenso(1250000)).toBe("um milhão duzentos e cinquenta mil reais"));
  it("1.000.000", () => expect(reaisExtenso(1000000)).toBe("um milhão de reais"));
  it("centavos", () => expect(reaisExtenso(1500.5)).toBe("mil e quinhentos reais e cinquenta centavos"));
});
