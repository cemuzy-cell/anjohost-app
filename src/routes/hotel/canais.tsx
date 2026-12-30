import { createFileRoute, Link } from "@tanstack/react-router";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { todayKey } from "@/modules/reservas/lib/dates";
import { carregarAnuncios, carregarEstrutura, importarReservasCanais, vincularAnuncio, type Anuncio, type ResultadoImportacao } from "@/modules/hotel/lib/db";
import { unidades } from "@/modules/hotel/lib/hotel";
import { Numero, Pagina, Painel, Vazio } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel/canais")({
  head: () => ({ meta: [{ title: "Canais · Hotel · Anjo Host" }] }),
  component: CanaisPage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;
const campo = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

function CanaisPage() {
  const [est, setEst] = useState<Estrutura | null>(null);
  const [anuncios, setAnuncios] = useState<Anuncio[]>([]);
  const [rodando, setRodando] = useState(false);
  const [res, setRes] = useState<ResultadoImportacao | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const [e, a] = await Promise.all([carregarEstrutura(), carregarAnuncios()]);
      setEst(e); setAnuncios(a);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao carregar."); }
  }, []);
  useEffect(() => void recarregar(), [recarregar]);

  const us = useMemo(() => (est ? unidades(est.quartos, est.leitos) : []), [est]);
  // linhas da tela: o dormitorio inteiro (anuncio de cama com varias vagas) e depois cada cama
  const linhas = useMemo(() => {
    const out: { quarto: (typeof us)[number]["quarto"]; leito: (typeof us)[number]["leito"]; dorm?: boolean }[] = [];
    for (const u of us) {
      if (u.leito && !out.some((x) => x.dorm && x.quarto.id === u.quarto.id)) out.push({ quarto: u.quarto, leito: null, dorm: true });
      out.push(u);
    }
    return out;
  }, [us]);
  const usados = new Map<string, string>();
  for (const u of linhas) {
    const lid = u.leito ? u.leito.listing_id : u.quarto.listing_id;
    if (lid) usados.set(lid, `${u.quarto.nome}${u.leito ? ` · ${u.leito.nome}` : ""}`);
  }

  async function vincular(alvo: "quarto" | "leito", id: string, listing: string) {
    try { await vincularAnuncio(alvo, id, listing || null); await recarregar(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  async function importar() {
    setRodando(true);
    try {
      const hoje = todayKey();
      const r = await importarReservasCanais(hoje, `${hoje.slice(0, 4)}-01-01`); // o ano inteiro, inclusive o que ja passou
      setRes(r);
      if (!r.vinculos) toast.info("Ligue pelo menos um quarto ou cama a um anúncio para importar.");
      else toast.success(`${r.criadas} nova(s), ${r.atualizadas} atualizada(s).`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao importar."); }
    finally { setRodando(false); }
  }

  return (
    <Pagina
      titulo="Canais"
      sub="Ligue cada quarto privativo ao seu anúncio e cada dormitório ao anúncio de cama (ou cama por cama). O anúncio do espaço inteiro (ex.: dormitório inteiro no Airbnb) ocupa todas as camas sozinho. As reservas do Booking, Hostelworld, Airbnb e demais canais entram no mapa sozinhas."
      acoes={<Button className="gap-1.5" onClick={() => void importar()} disabled={rodando}>{rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Importar reservas agora</Button>}
    >
      <div className="mb-8 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        <Numero rotulo="Unidades" valor={us.length} detalhe="quartos privativos + camas" />
        <Numero rotulo="Ligadas a anúncio" valor={usados.size} />
        <Numero rotulo="Anúncios no channel" valor={anuncios.length} />
        <Numero rotulo="Última importação" valor={res ? res.criadas + res.atualizadas : "—"} detalhe={res ? `${res.criadas} novas · ${res.atualizadas} atualizadas${res.conflitos.length ? ` · ${res.conflitos.length} com conflito` : ""}` : "o mapa também importa ao abrir"} />
      </div>

      {res && res.conflitos.length > 0 && (
        <Painel titulo="Reservas que não couberam" className="mb-6">
          <ul className="divide-y divide-border text-sm">
            {res.conflitos.map((c, i) => <li key={i} className="px-4 py-2.5">{c}</li>)}
          </ul>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Normalmente é uma reserva de balcão já ocupando a mesma cama. Mude uma das duas de cama no mapa e importe de novo.</p>
        </Painel>
      )}

      <Painel titulo="Quartos e camas">
        {!est ? <Vazio>Carregando…</Vazio> : !us.length ? (
          <Vazio>Cadastre os quartos em <Link to="/hotel/configurar" className="font-medium text-primary underline">Quartos e ajustes</Link> primeiro.</Vazio>
        ) : !anuncios.length ? (
          <Vazio>Nenhum anúncio no channel manager deste cliente ainda. Crie os anúncios em Reservas e volte aqui para ligar.</Vazio>
        ) : (
          <ul className="divide-y divide-border">
            {linhas.map((u) => {
              const alvo = u.leito ? "leito" : "quarto";
              const id = u.leito ? u.leito.id : u.quarto.id;
              const atual = (u.leito ? u.leito.listing_id : u.quarto.listing_id) ?? "";
              return (
                <li key={id} className="grid items-center gap-3 px-4 py-2.5 sm:grid-cols-[1fr_1.3fr]">
                  <span className="text-sm">
                    <span className="font-medium">{u.quarto.nome}</span>
                    {u.leito && <span className="text-muted-foreground"> · {u.leito.nome}</span>}
                    {u.quarto.andar && <span className="text-muted-foreground"> · {u.quarto.andar}</span>}
                    <span className="ml-2 text-xs text-muted-foreground">{u.dorm ? "dormitório: anúncio de cama, entra na primeira cama livre" : u.leito ? "cama de dormitório" : "quarto privativo"}</span>
                  </span>
                  <SelectSalvar className={campo} valor={atual} onSalvar={(v) => vincular(alvo, id, v)}>
                    <option value="">Sem anúncio (só balcão)</option>
                    {anuncios.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.short_name || a.name}{usados.has(a.id) && a.id !== atual ? ` (em ${usados.get(a.id)})` : ""}{a.active ? "" : " · inativo"}
                      </option>
                    ))}
                  </SelectSalvar>
                </li>
              );
            })}
          </ul>
        )}
      </Painel>
      <p className="mt-4 text-xs text-muted-foreground">Mudanças de data e cancelamentos feitos no canal são aplicados enquanto a hospedagem estiver só reservada. Depois do check-in, a recepção manda.</p>
    </Pagina>
  );
}
