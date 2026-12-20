import { z } from "zod";
import type { Database } from "@/modules/crm/integrations/supabase/types";

export type Lead = Database["public"]["Tables"]["leads"]["Row"];
export type LeadTipo = Database["public"]["Enums"]["lead_tipo"];
export type LeadEtapa = Database["public"]["Enums"]["lead_etapa"];

export const TIPOS: { value: LeadTipo; label: string }[] = [
  { value: "captacao_temporada", label: "Captação temporada" },
  { value: "captacao_venda", label: "Captação venda" },
  { value: "anuncio_venda", label: "Anúncio de venda" },
];

export const ETAPAS: { value: LeadEtapa; label: string }[] = [
  { value: "novo", label: "Novo" },
  { value: "em_contato", label: "Em contato" },
  { value: "negociacao", label: "Negociação" },
  { value: "concluido", label: "Concluído" },
  { value: "perdido", label: "Perdido" },
];

export const tipoLabel = (t: LeadTipo) => TIPOS.find((x) => x.value === t)?.label ?? t;

export const leadSchema = z.object({
  tipo: z.enum(["captacao_temporada", "captacao_venda", "anuncio_venda"]),
  etapa: z.enum(["novo", "em_contato", "negociacao", "concluido", "perdido"]),
  proprietario: z.string().trim().min(1, "Informe o nome do proprietário").max(120),
  celular: z.string().trim().min(8, "Celular inválido").max(30),
  bairro: z.string().trim().min(1, "Informe o bairro").max(80),
  email: z.string().trim().max(255).refine((v) => v === "" || z.string().email().safeParse(v).success, "E-mail inválido").optional(),
  endereco_completo: z.string().trim().max(1000).optional(),
  link_anuncio: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\/.+/i.test(v), "Link deve começar com http:// ou https://")
    .optional(),
  observacoes: z.string().trim().max(2000).optional(),
  responsavel_id: z.string().uuid().nullable().default(null),
  origem: z.string().nullable().default(null),
  atendente_cadastro: z.string().nullable().default(null),
  motivo_perda: z.string().nullable().default(null),
});

export const ORIGENS = ["Loja Copacabana", "Loja Centro", "Instagram", "Site", "WhatsApp", "Indicação", "Captação-Carlos", "Calculadora", "Talkguest"];
export const ATENDENTES = ["Carol", "Alanna", "João", "Rayan", "Caio", "Aline", "Mirela", "Cristian"];
export const MOTIVOS_PERDA = ["Fechou com concorrente", "Vai administrar sozinho", "Desistiu de alugar/vender", "Achou a taxa alta", "Sem retorno do proprietário", "Imóvel não se encaixa", "Outro"];
export type LeadInput = z.infer<typeof leadSchema>;

export const whatsappUrl = (celular: string) => {
  let d = celular.replace(/\D/g, "");
  if (d.length <= 11) d = "55" + d;
  return `https://wa.me/${d}`;
};
