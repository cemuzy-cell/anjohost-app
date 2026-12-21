import { describe, expect, it } from "vitest";
import { contatoSiteSchema, linkResposta, origemPermitida } from "@/lib/leads-site";

const base = { nome: "Ana Ruiz", pais: "mx", canal: "whatsapp", contato: "+52 55 1234 5678", imoveis: "6-10", idioma: "es" };
describe("formulário do site", () => {
  it("aceita contato válido e normaliza o país", () => {
    const r = contatoSiteSchema.safeParse(base);
    expect(r.success && r.data.pais).toBe("MX");
  });
  it("recusa e-mail inválido, país fora da lista e faixa inexistente", () => {
    expect(contatoSiteSchema.safeParse({ ...base, canal: "email", contato: "ana@" }).success).toBe(false);
    expect(contatoSiteSchema.safeParse({ ...base, pais: "US" }).success).toBe(false);
    expect(contatoSiteSchema.safeParse({ ...base, imoveis: "3" }).success).toBe(false);
    expect(contatoSiteSchema.safeParse({ ...base, idioma: "fr" }).success).toBe(false);
  });
  it("aceita telegram por usuário", () => {
    expect(contatoSiteSchema.safeParse({ ...base, canal: "telegram", contato: "@ana_host" }).success).toBe(true);
  });
  it("só libera as origens do site", () => {
    expect(origemPermitida("https://anjohost.com.br")).toBe(true);
    expect(origemPermitida("https://x.lovable.app")).toBe(true);
    expect(origemPermitida("https://evil.com")).toBe(false);
    expect(origemPermitida(null)).toBe(false);
  });
  it("monta o link de resposta", () => {
    expect(linkResposta("whatsapp", "+52 55 1234-5678")).toBe("https://wa.me/525512345678");
    expect(linkResposta("telegram", "@ana_host")).toBe("https://t.me/ana_host");
    expect(linkResposta("email", "a@b.com")).toBe("mailto:a@b.com");
  });
});
