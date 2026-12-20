import { describe, expect, it } from "vitest";
import { joinSuggestion } from "./ai-suggest";

describe("joinSuggestion", () => {
  it("adds a space between a word and the continuation", () => {
    expect(joinSuggestion("Hóspede relatou", "vazamento no banheiro")).toBe("Hóspede relatou vazamento no banheiro");
  });
  it("does not double the space when the text already ends with one", () => {
    expect(joinSuggestion("Hóspede relatou ", " vazamento")).toBe("Hóspede relatou vazamento");
  });
  it("attaches punctuation without a space", () => {
    expect(joinSuggestion("Técnico chega às 14h", ", confirmado")).toBe("Técnico chega às 14h, confirmado");
  });
});
