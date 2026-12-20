import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { DEFAULT_CHECKLIST } from "./checklist";

export type CleanerPerms = {
  show_access: boolean;
  show_apt_notes: boolean;
  allow_video: boolean;
  require_after_photo: boolean;
  show_pay: boolean;
  allow_observations: boolean;
};

export const DEFAULT_PERMS: CleanerPerms = {
  show_access: true,
  show_apt_notes: true,
  allow_video: true,
  require_after_photo: true,
  show_pay: false,
  allow_observations: true,
};

export const PERM_LABEL: Record<keyof CleanerPerms, { title: string; desc: string }> = {
  show_access: { title: "Ver acesso e Wi-Fi", desc: "Senha da porta, chaves e Wi-Fi do apartamento." },
  show_apt_notes: { title: "Ver anotações do apartamento", desc: "Observações fixas cadastradas no apartamento." },
  allow_video: { title: "Enviar vídeos", desc: "Além de fotos, pode enviar vídeos de antes e depois." },
  require_after_photo: { title: "Exigir foto de depois", desc: "Só pode concluir a limpeza com ao menos uma foto de depois." },
  show_pay: { title: "Ver quanto vai receber", desc: "Mostra o pagamento de cada limpeza." },
  allow_observations: { title: "Escrever observações", desc: "Pode registrar observações e acessar a aba Observações." },
};

export function useSettings() {
  return useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("*").eq("id", 1).maybeSingle();
      return {
        checklist: (data?.checklist as string[] | undefined) ?? DEFAULT_CHECKLIST,
        perms: { ...DEFAULT_PERMS, ...((data?.cleaner_perms as Partial<CleanerPerms>) ?? {}) },
      };
    },
  });
}

/* ---- "Ver como faxineira" (preview mode, supervisor only) ---- */
export type Preview = { cleanerId: string; name: string } | null;
const KEY = "anjohost-preview-cleaner";
const listeners = new Set<() => void>();
let cache: string | null | undefined;

function read(): string | null {
  if (typeof window === "undefined") return null;
  if (cache === undefined) cache = localStorage.getItem(KEY);
  return cache;
}

export function setPreview(p: Preview) {
  cache = p ? JSON.stringify(p) : null;
  if (p) localStorage.setItem(KEY, cache!);
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function usePreview(): Preview {
  const raw = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    read,
    () => null,
  );
  try { return raw ? (JSON.parse(raw) as Preview) : null; } catch { return null; }
}
