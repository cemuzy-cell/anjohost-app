import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { CameraCapture } from "@/modules/rh/components/CameraCapture";
import { useMe } from "@/modules/rh/hooks/use-me";

export const Route = createFileRoute("/rh/_authenticated/cadastro-facial")({
  head: () => ({ meta: [{ title: "Cadastro facial — Anjo Host ERP" }, { name: "description", content: "Cadastre sua foto de referência." }] }),
  component: Cadastro,
});

function Cadastro() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function save(dataUrl: string) {
    if (!me) return;
    setBusy(true);
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const path = `${me.id}/referencia.jpg`;
      const { error } = await supabase.storage.from("faces").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      const { error: e2 } = await supabase.from("profiles").update({ face_photo_path: path }).eq("id", me.id);
      if (e2) throw e2;
      toast.success("Rosto cadastrado!");
      await qc.invalidateQueries({ queryKey: ["me"] });
      navigate({ to: "/rh/painel" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">Cadastro facial</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Posicione o rosto dentro do contorno, em local iluminado, sem óculos escuros ou boné.
        {me?.profile?.face_photo_path && " Você já tem um cadastro — capturar de novo substitui a foto."}
      </p>
      <div className="mt-6">
        <CameraCapture onCapture={save} disabled={busy} label={busy ? "Salvando..." : "Salvar meu rosto"} />
      </div>
    </div>
  );
}
