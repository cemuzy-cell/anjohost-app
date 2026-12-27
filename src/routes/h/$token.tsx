import { locale, moeda } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarDays, Clock, KeyRound, Loader2, MapPin, MessageCircle, ScrollText, ShoppingBag, Wifi } from "lucide-react";
import { obterGuia, pedirExtra } from "@/modules/reservas/lib/guia.functions";
import { FichaHospedes } from "@/modules/reservas/components/FichaHospedes";

export const Route = createFileRoute("/h/$token")({
  ssr: false,
  head: () => ({ meta: [{ title: "Sua estadia" }, { name: "robots", content: "noindex" }] }),
  component: GuiaHospede,
});

type Dados = Awaited<ReturnType<typeof obterGuia>>;
type Rec = { nome: string; tipo: string; descricao?: string; link?: string };
const dataBR = (k: string) => k.split("-").reverse().join("/");
const brl = (v: number) => v.toLocaleString(locale(), { style: "currency", currency: moeda() });

function GuiaHospede() {
  const { token } = Route.useParams();
  const [d, setD] = useState<Dados | null>(null);
  const [pedido, setPedido] = useState<Record<string, "enviando" | "ok" | string>>({});

  useEffect(() => {
    void obterGuia({ data: { token } }).then(setD).catch(() => setD({ ok: false }));
  }, [token]);

  if (!d) return <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC]"><Loader2 className="h-6 w-6 animate-spin text-[#1E3D3A]" /></div>;
  if (!d.ok) return <div className="flex min-h-screen items-center justify-center bg-[#F7F3EC] p-6 text-center text-[#6A6259]">Este link não está mais ativo. Fale com o seu anfitrião.</div>;

  const g = d.guia as Record<string, string>;
  const recs = (Array.isArray(d.guia["recomendacoes"]) ? d.guia["recomendacoes"] : []) as Rec[];
  const fone = d.contato.replace(/\D/g, "");
  const wa = fone.length >= 10 ? `https://wa.me/${fone.length <= 11 ? "55" + fone : fone}` : null;

  async function pedir(id: string, nome: string) {
    setPedido((p) => ({ ...p, [id]: "enviando" }));
    const r = await pedirExtra({ data: { token, extraId: id } }).catch(() => ({ ok: false as const, error: "Erro de conexão" }));
    setPedido((p) => ({ ...p, [id]: r.ok ? "ok" : r.error }));
    if (r.ok && wa) window.open(`${wa}?text=${encodeURIComponent(`Olá! Acabei de pedir pelo guia: ${nome}.`)}`, "_blank");
  }

  return (
    <div className="min-h-screen bg-[#F7F3EC] pb-16 text-[#1A201E]">
      <header className="bg-[#152E2B] px-5 pb-10 pt-8 text-[#F4EFE7]">
        <div className="mx-auto max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D3A85B]">{d.anfitriao || "Sua estadia"}</p>
          <h1 className="mt-2 font-display text-3xl font-semibold leading-tight">Olá{d.hospede ? `, ${d.hospede}` : ""}! Bem-vindo(a) ao {d.imovel}.</h1>
          <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-white/[0.07] p-3"><p className="flex items-center gap-1.5 text-[#F4EFE7]/60"><CalendarDays className="h-3.5 w-3.5" /> Entrada</p><p className="mt-0.5 font-semibold">{dataBR(d.entrada)} · a partir das {d.horaEntrada}</p></div>
            <div className="rounded-xl bg-white/[0.07] p-3"><p className="flex items-center gap-1.5 text-[#F4EFE7]/60"><Clock className="h-3.5 w-3.5" /> Saída</p><p className="mt-0.5 font-semibold">{dataBR(d.saida)} · até {d.horaSaida}</p></div>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-5 max-w-xl space-y-4 px-4">
        <FichaHospedes token={token} />
        {g["endereco"] && <Bloco icon={MapPin} titulo="Endereço"><p>{g["endereco"]}</p>{g["como_chegar"] && <p className="mt-2 text-[#6A6259]">{g["como_chegar"]}</p>}<a className="mt-2 inline-block font-medium text-[#1E3D3A] underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(g["endereco"])}`} target="_blank" rel="noreferrer">Abrir no mapa</a></Bloco>}
        {g["acesso"] && <Bloco icon={KeyRound} titulo="Como entrar"><p className="whitespace-pre-wrap">{g["acesso"]}</p></Bloco>}
        {(g["wifi_rede"] || g["wifi_senha"]) && <Bloco icon={Wifi} titulo="Wi-Fi"><p>Rede: <b>{g["wifi_rede"]}</b></p><p>Senha: <b className="select-all">{g["wifi_senha"]}</b></p></Bloco>}
        {g["regras"] && <Bloco icon={ScrollText} titulo="Regras da casa"><p className="whitespace-pre-wrap">{g["regras"]}</p></Bloco>}
        {g["checkout"] && <Bloco icon={Clock} titulo="Na saída"><p className="whitespace-pre-wrap">{g["checkout"]}</p></Bloco>}

        {d.extras.length > 0 && (
          <Bloco icon={ShoppingBag} titulo="Extras para a sua estadia">
            <ul className="space-y-3">
              {d.extras.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-xl border border-[#E4DCCF] p-3">
                  <div className="flex-1"><p className="font-semibold">{e.nome}</p>{e.descricao && <p className="text-sm text-[#6A6259]">{e.descricao}</p>}<p className="mt-0.5 text-sm font-medium text-[#1E3D3A]">{e.preco ? brl(e.preco) : "sob consulta"}</p></div>
                  {pedido[e.id] === "ok" ? <span className="text-sm font-medium text-[#2F8F5B]">Pedido enviado</span> : (
                    <button onClick={() => void pedir(e.id, e.nome)} disabled={pedido[e.id] === "enviando"} className="rounded-xl bg-[#1E3D3A] px-4 py-2 text-sm font-semibold text-[#F4EFE7] disabled:opacity-60">{pedido[e.id] === "enviando" ? "…" : "Quero"}</button>
                  )}
                  {pedido[e.id] && !["ok", "enviando"].includes(pedido[e.id]!) && <p className="w-full text-xs text-[#B42318]">{pedido[e.id]}</p>}
                </li>
              ))}
            </ul>
          </Bloco>
        )}

        {recs.length > 0 && (
          <Bloco icon={MapPin} titulo="Dicas do bairro">
            <ul className="space-y-3">
              {recs.map((r, i) => (
                <li key={i}><p className="font-semibold">{r.nome} <span className="text-xs font-normal text-[#6A6259]">· {r.tipo}</span></p>{r.descricao && <p className="text-sm text-[#6A6259]">{r.descricao}</p>}{r.link && <a href={r.link} target="_blank" rel="noreferrer" className="text-sm text-[#1E3D3A] underline">ver</a>}</li>
              ))}
            </ul>
          </Bloco>
        )}

        {wa && (
          <a href={wa} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-[#1E3D3A] p-4 font-semibold text-[#F4EFE7]">
            <MessageCircle className="h-5 w-5 text-[#D3A85B]" /> Falar com o anfitrião
          </a>
        )}
      </main>
    </div>
  );
}

function Bloco({ icon: Icon, titulo, children }: { icon: typeof MapPin; titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#E4DCCF] bg-white p-5 text-[15px] leading-relaxed shadow-[0_8px_24px_-20px_rgb(30_61_58/0.4)]">
      <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold"><Icon className="h-4 w-4 text-[#B8893B]" /> {titulo}</h2>
      {children}
    </section>
  );
}
