import { z } from "zod";

export const calculadoraContatoSchema = z.object({
  contato_id: z.string().uuid(),
  nome: z.string().trim().min(3).max(120),
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()),
  telefone: z.string().trim().max(30).refine((v) => /^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, "Telefone inválido"),
  cep: z.string().trim().regex(/^\d{5}-?\d{3}$/),
  endereco: z.string().trim().min(5).max(200),
  complemento: z.string().trim().max(100).optional(),
  cidade: z.string().trim().min(2).max(100),
  bairro: z.string().trim().min(1).max(80).optional(),
  outra: z.boolean().default(false),
}).strict();

export function calculadoraLead(input: z.infer<typeof calculadoraContatoSchema>) {
  return {
    calculadora_contato_id: input.contato_id,
    proprietario: input.nome,
    email: input.email,
    celular: input.telefone,
    endereco_completo: [input.endereco, input.complemento, input.cidade, `CEP ${input.cep}`].filter(Boolean).join(" · "),
    bairro: input.bairro ?? "Não informado",
    origem: "Calculadora",
    etapa: "novo" as const,
    tipo: "captacao_temporada" as const,
    observacoes: input.outra ? "Localidade fora da calculadora — retornar contato" : null,
    created_by: null,
  };
}