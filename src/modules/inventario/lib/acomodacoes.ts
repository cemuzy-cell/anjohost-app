import { useEffect, useState } from "react";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import type { Database } from "@/modules/inventario/integrations/supabase/types";

export type Acomodacao = Database["public"]["Tables"]["acomodacoes"]["Row"];
export type CampoKey = keyof Acomodacao;

export type Campo = { key: CampoKey; label: string; long?: boolean; link?: boolean; copy?: boolean };

export const SECOES: Record<"acomodacao" | "textos" | "links" | "acesso" | "distrato", Campo[]> = {
  acomodacao: [
    { key: "apelido", label: "Apelido" },
    { key: "bairro", label: "Bairro" },
    { key: "nome", label: "Nome da acomodação", long: true },
    { key: "predio", label: "Prédio" },
    { key: "endereco", label: "Endereço", copy: true },
    { key: "guests", label: "Hóspedes" },
    { key: "in_out", label: "Check-in / Check-out" },
    { key: "tipo_cama", label: "Tipo de cama" },
    { key: "portaria", label: "Portaria" },
    { key: "infos", label: "Informações", long: true },
  ],
  textos: [
    { key: "texto_automatico", label: "Texto automático (pré check-in)", long: true, copy: true },
    { key: "texto_liberado", label: "Texto acomodação liberada", long: true, copy: true },
  ],
  links: [
    { key: "link_airbnb", label: "Airbnb", link: true },
    { key: "link_booking", label: "Booking", link: true },
    { key: "link_anjohost", label: "Site Anjo Host", link: true },
    { key: "proprietario", label: "Proprietário" },
    { key: "proprietario_telefone", label: "Telefone do proprietário", copy: true },
    { key: "grupo_whatsapp", label: "Grupo de WhatsApp" },
  ],
  acesso: [
    { key: "wifi", label: "Wi-Fi (rede e senha)", long: true, copy: true },
    { key: "senha_usuario", label: "Senha usuário (fechadura)", copy: true },
    { key: "senha_master", label: "Senha master", copy: true },
    { key: "senha_padrao", label: "Padrão da senha" },
    { key: "documento", label: "Documentos" },
    { key: "doc_para_quem", label: "Enviar para" },
    { key: "doc_por_onde", label: "Por onde enviar" },
    { key: "doc_checkin", label: "Check-in (portaria)" },
  ],
  distrato: [{ key: "distrato", label: "Distrato", long: true, copy: true }],
};

const signedCache = new Map<string, string>();

export function useFotoUrl(ref: string) {
  const external = /^https?:\/\//.test(ref);
  const [url, setUrl] = useState<string | null>(external ? ref : (signedCache.get(ref) ?? null));
  useEffect(() => {
    if (external || signedCache.has(ref)) return;
    supabase.storage
      .from("fotos")
      .createSignedUrl(ref, 60 * 60 * 6)
      .then(({ data }) => {
        if (data?.signedUrl) {
          signedCache.set(ref, data.signedUrl);
          setUrl(data.signedUrl);
        }
      });
  }, [ref, external]);
  return url;
}
