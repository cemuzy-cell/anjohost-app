import { z } from "zod";
import { ETAPAS, tipoLabel, type LeadEtapa, type LeadTipo } from "./leads";

/** Origem fixa dos leads criados pelo Suh Talk Guest. */
export const ORIGEM_TALKGUEST = "Talkguest";

const opcional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const telefoneSchema = z
  .string()
  .trim()
  .max(30)
  .refine((v) => /^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 15, "Telefone inválido");

export const leadExternoSchema = z
  .object({
    nome: z.string().trim().min(2).max(120),
    telefone: telefoneSchema,
    email: z.string().trim().max(255).optional().refine((v) => !v || z.string().email().safeParse(v).success, "E-mail inválido").transform((v) => (v ? v.toLowerCase() : null)),
    bairro: opcional(80),
    tipo: z.enum(["captacao_temporada", "captacao_venda", "anuncio_venda"]).default("captacao_temporada"),
    observacoes: opcional(2000),
    atendente: opcional(80),
  })
  .strict();

export type LeadExterno = z.infer<typeof leadExternoSchema>;

export type LeadEncontrado = {
  id: string;
  proprietario: string;
  etapa: LeadEtapa;
  tipo: LeadTipo;
  origem: string | null;
  responsavel: string | null;
  criado_em: string;
  atualizado_em: string;
};

/** Formato devolvido ao Talkguest: só o necessário para mostrar o lead na conversa. */
export function leadResposta(l: LeadEncontrado) {
  return {
    id: l.id,
    nome: l.proprietario,
    etapa: l.etapa,
    etapa_nome: ETAPAS.find((e) => e.value === l.etapa)?.label ?? l.etapa,
    tipo: l.tipo,
    tipo_nome: tipoLabel(l.tipo),
    origem: l.origem,
    responsavel: l.responsavel,
    criado_em: l.criado_em,
    atualizado_em: l.atualizado_em,
  };
}
