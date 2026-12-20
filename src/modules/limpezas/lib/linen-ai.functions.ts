import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";

const input = z.object({
  guests: z.number().int().min(1).max(30),
  nights: z.number().int().min(1).max(120),
  apartmentName: z.string().trim().max(160).optional().default(""),
  bedrooms: z.number().int().min(0).max(20),
  bathrooms: z.number().int().min(0).max(20),
  doubleBeds: z.number().int().min(0).max(20),
  singleBeds: z.number().int().min(0).max(20),
  sofaBeds: z.number().int().min(0).max(20),
  details: z.string().trim().max(1500).optional().default(""),
});

export type LinenKit = {
  itens: { item: string; quantidade: number; motivo: string }[];
  trocas: string;
  observacoes: string;
};

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["itens", "trocas", "observacoes"],
  properties: {
    itens: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["item", "quantidade", "motivo"],
        properties: {
          item: { type: "string", description: "Nome do item de enxoval em português" },
          quantidade: { type: "integer", description: "Quantidade total para a estadia" },
          motivo: { type: "string", description: "Explicação curta do cálculo" },
        },
      },
    },
    trocas: { type: "string", description: "Quando trocar a roupa de cama e as toalhas durante a estadia" },
    observacoes: { type: "string", description: "Dicas curtas para a supervisão (até 3 frases)" },
  },
} as const;

/** Supervision asks the AI for a linen kit (items + quantities) for one stay. */
export const suggestLinenKit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }): Promise<LinenKit> => {
    const { data: isSup } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "supervisor" });
    if (!isSup) throw new Error("Só a supervisão pode pedir sugestões de enxoval.");

    const { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } = await import("@lovable.dev/ai-gateway");
    const stay = [
      `Hóspedes: ${data.guests}`,
      `Noites: ${data.nights}`,
      data.apartmentName && `Apartamento: ${data.apartmentName}`,
      `Quartos: ${data.bedrooms}`,
      `Banheiros: ${data.bathrooms}`,
      `Camas de casal: ${data.doubleBeds}`,
      `Camas de solteiro: ${data.singleBeds}`,
      `Sofás-cama: ${data.sofaBeds}`,
      data.details && `Detalhes da acomodação: ${data.details}`,
    ].filter(Boolean).join("\n");

    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions:
          "Você é especialista em enxoval de apartamentos de temporada (Airbnb) no Rio de Janeiro e ajuda a equipe da Anjo Host. " +
          "Monte o kit de enxoval para a estadia informada: roupa de cama por tipo de cama (lençol de baixo, lençol de cima, fronhas, edredom ou manta), " +
          "travesseiros, toalhas de banho, toalhas de rosto, tapetes de banheiro, panos de prato e itens de praia se fizer sentido. " +
          "Considere trocas de roupa de cama e toalhas em estadias longas (em geral a cada 3 a 4 noites) e um pequeno reserva. " +
          "Quantidades são o total a levar para o apartamento. Responda em português do Brasil, com nomes de itens curtos.",
        input: [{ role: "user", content: `Monte o kit de enxoval para esta estadia:\n${stay}` }],
        text: { format: { type: "json_schema", name: "kit_enxoval", strict: true, schema } },
      });
      let text = "";
      for (const item of res.output ?? []) {
        if (item.type !== "message") continue;
        for (const c of item.content) if (c.type === "output_text") text += c.text;
      }
      if (!text) throw new Error("A IA não devolveu uma sugestão. Tente de novo.");
      const kit = JSON.parse(text) as LinenKit;
      kit.itens = kit.itens.filter((i) => i.item && i.quantidade > 0);
      return kit;
    } catch (e) {
      if (e instanceof PaymentRequiredError) throw new Error("Os créditos de IA do workspace acabaram. Adicione créditos para continuar usando as sugestões.");
      if (e instanceof RateLimitError) throw new Error("Muitos pedidos agora. Espere um pouco e tente de novo.");
      if (e instanceof GatewayError) {
        console.error("suggestLinenKit gateway", e.code, e.httpStatus, e.message);
        throw new Error("Não foi possível gerar a sugestão agora. Tente de novo em instantes.");
      }
      throw e;
    }
  });
