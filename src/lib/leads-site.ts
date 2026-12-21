import { z } from "zod";

/** Países que o site atende (código ISO -> nome em português). */
export const PAISES_SITE: Record<string, string> = {
  BR: "Brasil", AR: "Argentina", BO: "Bolívia", CL: "Chile", CO: "Colômbia", CR: "Costa Rica", CU: "Cuba", EC: "Equador",
  SV: "El Salvador", GT: "Guatemala", HN: "Honduras", MX: "México", NI: "Nicarágua", PA: "Panamá", PY: "Paraguai", PE: "Peru",
  PR: "Porto Rico", DO: "República Dominicana", UY: "Uruguai", VE: "Venezuela", PT: "Portugal", ES: "Espanha", MT: "Malta",
  AO: "Angola", CV: "Cabo Verde", AE: "Emirados Árabes Unidos", SA: "Arábia Saudita", QA: "Catar", OUTRO: "Outro",
};
export const FAIXAS_IMOVEIS = ["1", "2-5", "6-10", "11-20", "21-40", "41-100", "100+"] as const;
export const CANAIS = ["whatsapp", "telegram", "email"] as const;
export const IDIOMAS_SITE = { pt: "Português", es: "Español", en: "English" } as const;

export const contatoSiteSchema = z
  .object({
    nome: z.string().trim().min(2).max(120),
    pais: z.string().trim().toUpperCase().refine((p) => p in PAISES_SITE, "país inválido"),
    canal: z.enum(CANAIS),
    contato: z.string().trim().min(3).max(160),
    imoveis: z.enum(FAIXAS_IMOVEIS),
    idioma: z.enum(["pt", "es", "en"]), // idioma em que a pessoa quer ser atendida
    pagina: z.string().trim().max(300).optional(),
    origem: z.string().trim().max(300).optional(),
    empresa_site: z.string().max(200).optional(), // honeypot: pessoas não preenchem
  })
  .superRefine((d, ctx) => {
    if (d.canal === "email" && !z.string().email().safeParse(d.contato).success)
      ctx.addIssue({ code: "custom", path: ["contato"], message: "e-mail inválido" });
    if (d.canal === "whatsapp" && d.contato.replace(/\D/g, "").length < 8)
      ctx.addIssue({ code: "custom", path: ["contato"], message: "número inválido" });
    if (d.canal === "telegram" && !/^(@?[A-Za-z0-9_]{4,32}|\+?[\d\s().-]{8,20})$/.test(d.contato))
      ctx.addIssue({ code: "custom", path: ["contato"], message: "usuário ou número inválido" });
  });

export type ContatoSite = z.infer<typeof contatoSiteSchema>;

/** Origens que podem enviar o formulário. */
export function origemPermitida(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const h = new URL(origin).hostname;
    return h === "anjohost.com.br" || h === "www.anjohost.com.br" || h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com") || h === "localhost";
  } catch {
    return false;
  }
}

/** Link para responder o contato pelo canal escolhido. */
export function linkResposta(canal: string, contato: string): string {
  if (canal === "whatsapp") return "https://wa.me/" + contato.replace(/\D/g, "");
  if (canal === "telegram") return contato.startsWith("@") || /^[A-Za-z]/.test(contato) ? "https://t.me/" + contato.replace(/^@/, "") : "https://t.me/+" + contato.replace(/\D/g, "");
  return "mailto:" + contato;
}
