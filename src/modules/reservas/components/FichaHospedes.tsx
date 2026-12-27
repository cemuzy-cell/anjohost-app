import { useEffect, useState } from "react";
import { Camera, CheckCircle2, IdCard, Loader2, Plus, Trash2, UserRound } from "lucide-react";
import { obterFicha, salvarFicha, urlEnvioDocumento } from "@/modules/reservas/lib/guia.functions";

// Ficha preenchida pelo proprio hospede no guia da estadia: dados de cada pessoa,
// foto do documento (frente e verso) e uma selfie, para identificacao e portaria.

type TipoFoto = "frente" | "verso" | "selfie";
type Foto = { path: string; preview: string } | null;
type Pessoa = {
  nome: string;
  docTipo: "rg" | "cnh" | "passaporte" | "rne" | "outro";
  documento: string;
  nascimento: string;
  nacionalidade: string;
  telefone: string;
  email: string;
  frente: Foto;
  verso: Foto;
  selfie: Foto;
};

const vazia = (nome = ""): Pessoa => ({ nome, docTipo: "rg", documento: "", nascimento: "", nacionalidade: "Brasileira", telefone: "", email: "", frente: null, verso: null, selfie: null });
const TIPOS: { v: Pessoa["docTipo"]; l: string }[] = [
  { v: "rg", l: "RG" },
  { v: "cnh", l: "CNH" },
  { v: "passaporte", l: "Passaporte" },
  { v: "rne", l: "RNE / CRNM" },
  { v: "outro", l: "Outro" },
];
const input = "w-full rounded-xl border border-[#E4DCCF] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#1E3D3A]";

/** Reduz a foto para no maximo 1600 px em JPEG (fotos de celular chegam com 5 a 10 MB). */
async function comprimir(file: File): Promise<{ blob: Blob; ext: "jpg" | "png" | "webp" | "heic" | "heif" | "jpeg" }> {
  try {
    const bmp = await createImageBitmap(file);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.82));
    if (blob) return { blob, ext: "jpg" };
  } catch {
    /* formato que o navegador nao abre (ex.: HEIC fora do iPhone): envia o original */
  }
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  return { blob: file, ext: (["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(ext) ? ext : "jpg") as "jpg" };
}

export function FichaHospedes({ token }: { token: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof obterFicha>> | null>(null);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [editar, setEditar] = useState(false);

  useEffect(() => {
    void obterFicha({ data: { token } }).then((r) => {
      setInfo(r);
      if (r.ok) setPessoas(Array.from({ length: r.hospedes }, (_, i) => vazia(i === 0 ? r.nomePrincipal : "")));
    }).catch(() => setInfo({ ok: false }));
  }, [token]);

  if (!info?.ok) return null;
  const up = (i: number, p: Partial<Pessoa>) => setPessoas((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function foto(i: number, tipo: TipoFoto, file: File | undefined) {
    if (!file) return;
    const chave = `${i}-${tipo}`;
    setEnviando(chave);
    setErro(null);
    try {
      const { blob, ext } = await comprimir(file);
      const u = await urlEnvioDocumento({ data: { token, tipo, ext } });
      if (!u.ok) throw new Error(u.error);
      const res = await fetch(u.url, { method: "PUT", headers: { "content-type": blob.type || "image/jpeg", "x-upsert": "false" }, body: blob });
      if (!res.ok) throw new Error("Falha no envio da foto.");
      up(i, { [tipo]: { path: u.path, preview: URL.createObjectURL(blob) } } as Partial<Pessoa>);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar a foto. Tente de novo.");
    } finally {
      setEnviando(null);
    }
  }

  function validar(): string | null {
    for (const [i, p] of pessoas.entries()) {
      const quem = i === 0 ? "do hóspede principal" : `do hóspede ${i + 1}`;
      if (p.nome.trim().length < 3) return `Preencha o nome completo ${quem}.`;
      if (p.documento.trim().length < 4) return `Preencha o número do documento ${quem}.`;
      if (!p.nascimento) return `Preencha a data de nascimento ${quem}.`;
      if (!p.frente) return `Envie a foto do documento (frente) ${quem}.`;
      if (p.docTipo !== "passaporte" && !p.verso) return `Envie a foto do verso do documento ${quem}.`;
      if (!p.selfie) return `Envie a selfie ${quem}.`;
    }
    if (pessoas[0] && !pessoas[0].telefone.trim()) return "Informe um telefone do hóspede principal.";
    if (!consent) return "Para enviar, marque a autorização de uso dos dados.";
    return null;
  }

  async function enviar() {
    const e = validar();
    if (e) return setErro(e);
    setSalvando(true);
    setErro(null);
    const r = await salvarFicha({
      data: {
        token,
        consentimento: true,
        pessoas: pessoas.map((p) => ({
          nome: p.nome.trim(), docTipo: p.docTipo, documento: p.documento.trim(), nascimento: p.nascimento,
          nacionalidade: p.nacionalidade.trim(), telefone: p.telefone.trim(), email: p.email.trim(),
          docFrente: p.frente!.path, docVerso: p.verso?.path ?? "", selfie: p.selfie!.path,
        })),
      },
    }).catch(() => ({ ok: false as const, error: "Erro de conexão. Tente de novo." }));
    setSalvando(false);
    if (!r.ok) return setErro(r.error);
    setInfo({ ...info!, ok: true, enviadaEm: new Date().toISOString(), enviados: pessoas.map((p) => p.nome) } as typeof info);
    setEditar(false);
  }

  const cabecalho = (
    <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-semibold"><IdCard className="h-4 w-4 text-[#B8893B]" /> Ficha dos hóspedes</h2>
  );

  if (info.enviadaEm && !editar) {
    return (
      <section id="ficha" className="rounded-2xl border border-[#BFE3CC] bg-[#F1FAF4] p-5 text-[15px] leading-relaxed">
        {cabecalho}
        <p className="flex items-center gap-2 font-medium text-[#2F8F5B]"><CheckCircle2 className="h-4 w-4" /> Ficha enviada. Obrigado!</p>
        {info.enviados.length > 0 && <p className="mt-1 text-sm text-[#4A4540]">Hóspedes: {info.enviados.join(", ")}</p>}
        <button onClick={() => setEditar(true)} className="mt-3 text-sm font-medium text-[#1E3D3A] underline">Corrigir ou incluir alguém</button>
      </section>
    );
  }

  return (
    <section id="ficha" className="rounded-2xl border border-[#D3A85B]/60 bg-white p-5 text-[15px] leading-relaxed shadow-[0_8px_24px_-20px_rgb(30_61_58/0.4)]">
      {cabecalho}
      <p className="text-sm text-[#6A6259]">Antes da chegada, precisamos dos dados de cada pessoa que vai se hospedar, com a foto do documento e uma selfie. É rápido e pode ser feito pelo celular.</p>

      <div className="mt-4 space-y-4">
        {pessoas.map((p, i) => (
          <div key={i} className="rounded-xl border border-[#E4DCCF] bg-[#FBF8F3] p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold text-[#1E3D3A]"><UserRound className="h-4 w-4" /> {i === 0 ? "Hóspede principal" : `Hóspede ${i + 1}`}</p>
              {i > 0 && <button onClick={() => setPessoas(pessoas.filter((_, j) => j !== i))} className="text-[#B42318]" aria-label="Remover"><Trash2 className="h-4 w-4" /></button>}
            </div>
            <div className="grid gap-2.5">
              <input className={input} placeholder="Nome completo" value={p.nome} onChange={(e) => up(i, { nome: e.target.value })} />
              <div className="grid grid-cols-[auto_1fr] gap-2">
                <select className={input} value={p.docTipo} onChange={(e) => up(i, { docTipo: e.target.value as Pessoa["docTipo"] })}>
                  {TIPOS.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                </select>
                <input className={input} placeholder="Número do documento" value={p.documento} onChange={(e) => up(i, { documento: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-[#6A6259]">Nascimento<input type="date" className={input} value={p.nascimento} onChange={(e) => up(i, { nascimento: e.target.value })} /></label>
                <label className="text-xs text-[#6A6259]">Nacionalidade<input className={input} value={p.nacionalidade} onChange={(e) => up(i, { nacionalidade: e.target.value })} /></label>
              </div>
              {i === 0 && (
                <div className="grid grid-cols-2 gap-2">
                  <input className={input} type="tel" placeholder="Telefone / WhatsApp" value={p.telefone} onChange={(e) => up(i, { telefone: e.target.value })} />
                  <input className={input} type="email" placeholder="E-mail" value={p.email} onChange={(e) => up(i, { email: e.target.value })} />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["frente", "Documento (frente)", "environment"],
                  ["verso", p.docTipo === "passaporte" ? "Verso (opcional)" : "Documento (verso)", "environment"],
                  ["selfie", "Selfie", "user"],
                ] as [TipoFoto, string, "user" | "environment"][]).map(([tipo, rotulo, cap]) => {
                  const f = p[tipo];
                  const ocupado = enviando === `${i}-${tipo}`;
                  return (
                    <label key={tipo} className="flex cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-[#CFC4B3] bg-white p-2 text-center text-xs text-[#6A6259]" style={{ minHeight: 96 }}>
                      {ocupado ? <Loader2 className="h-5 w-5 animate-spin text-[#1E3D3A]" /> : f ? <img src={f.preview} alt={rotulo} className="h-16 w-full rounded-md object-cover" /> : <Camera className="h-5 w-5 text-[#B8893B]" />}
                      <span className={f ? "font-medium text-[#2F8F5B]" : ""}>{f ? "Enviada ✓" : rotulo}</span>
                      <input type="file" accept="image/*" capture={cap} className="hidden" onChange={(e) => void foto(i, tipo, e.target.files?.[0])} />
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-[#6A6259]">Na selfie, rosto inteiro, sem óculos escuros nem boné. Menores de idade: documento com foto ou certidão de nascimento.</p>
            </div>
          </div>
        ))}
      </div>

      <button onClick={() => setPessoas([...pessoas, vazia()])} className="mt-3 flex items-center gap-1.5 text-sm font-medium text-[#1E3D3A]"><Plus className="h-4 w-4" /> Adicionar hóspede</button>

      <label className="mt-4 flex items-start gap-2 text-sm text-[#4A4540]">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Autorizo o uso destes dados e imagens só para identificar os hóspedes e liberar a entrada no imóvel e no condomínio, conforme a LGPD. Eles ficam guardados com segurança e não são compartilhados para outros fins.</span>
      </label>

      {erro && <p className="mt-3 rounded-lg bg-[#FEF3F2] p-2.5 text-sm text-[#B42318]">{erro}</p>}
      <button onClick={() => void enviar()} disabled={salvando || !!enviando} className="mt-4 w-full rounded-2xl bg-[#1E3D3A] p-3.5 font-semibold text-[#F4EFE7] disabled:opacity-60">
        {salvando ? "Enviando…" : "Enviar ficha"}
      </button>
    </section>
  );
}
