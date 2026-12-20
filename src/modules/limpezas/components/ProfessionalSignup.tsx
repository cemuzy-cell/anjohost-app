import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import logo from "@/assets/anjohost-logo.svg";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { registerProfessional } from "@/modules/limpezas/lib/professionals.functions";

export type ProKind = "maintenance" | "cleaner";

export const SERVICES: Record<ProKind, string[]> = {
  maintenance: [
    "Lavanderia", "Lavagem de enxoval", "Aluguel de enxoval", "Chaveiro", "Elétrica", "Hidráulica", "Ar-condicionado",
    "Pintura", "Marcenaria", "Serralheria", "Eletrodomésticos", "Vidraçaria", "Dedetização", "Gás",
    "Limpeza de estofados", "Reparos gerais",
  ],
  cleaner: [
    "Limpeza de check-out", "Faxina pesada", "Limpeza pós-obra", "Passar roupa",
    "Lavanderia", "Organização", "Limpeza de vidros",
  ],
};

const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const SHIFTS = ["Manhã", "Tarde", "Noite"];
const YEARS = ["Menos de 1 ano", "1 a 3 anos", "3 a 5 anos", "Mais de 5 anos"];

export const KIND_TITLE: Record<ProKind, string> = {
  maintenance: "Manutenção e prestadores de serviço",
  cleaner: "Diaristas de limpeza",
};

function Chip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
    >
      {children}
    </button>
  );
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export function ProfessionalSignup({ kind }: { kind: ProKind }) {
  const navigate = useNavigate();
  const register = useServerFn(registerProfessional);
  const [personType, setPersonType] = useState<"pf" | "pj">("pf");
  const [taxType, setTaxType] = useState<"cpf" | "mei" | "">("");
  const [f, setF] = useState({ fullName: "", companyName: "", documentNumber: "", phone: "", email: "", password: "", password2: "", regions: "", years: "", experience: "", website: "", meiCnpj: "", address: "" });
  const [services, setServices] = useState<string[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [shifts, setShifts] = useState<string[]>([]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [doc, setDoc] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const isPj = kind === "maintenance" && personType === "pj";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password !== f.password2) { toast.error("As duas senhas não são iguais."); return; }
    if (kind === "cleaner" && !taxType) { toast.error("Diga se você trabalha como pessoa física (CPF) ou MEI."); return; }
    if (!services.length) { toast.error("Escolha pelo menos um serviço."); return; }
    if (!days.length || !shifts.length) { toast.error("Marque os dias e os turnos em que pode trabalhar."); return; }
    if (!f.years) { toast.error("Informe o tempo de experiência."); return; }
    if (!photo) { toast.error(isPj ? "Envie o logo da empresa ou uma foto do responsável." : "Envie uma foto sua."); return; }
    if (!doc) { toast.error(isPj ? "Envie uma foto do cartão CNPJ ou contrato social." : "Envie uma foto do seu documento (RG ou CNH)."); return; }
    setBusy(true);
    try {
      await register({
        data: {
          kind,
          personType: kind === "cleaner" ? "pf" : personType,
          fullName: f.fullName,
          companyName: isPj ? f.companyName : "",
          documentNumber: f.documentNumber,
          phone: f.phone,
          email: f.email,
          password: f.password,
          regions: f.regions,
          availability: `${days.join(", ")} · ${shifts.join(", ")}`,
          experience: `${f.years}${f.experience.trim() ? ` — ${f.experience.trim()}` : ""}`,
          services,
          website: f.website,
          ...(kind === "cleaner" ? { taxType: taxType || undefined, meiCnpj: taxType === "mei" ? f.meiCnpj : "", address: f.address } : {}),
        },
      });
      const { data: s, error } = await supabase.auth.signInWithPassword({ email: f.email.trim().toLowerCase(), password: f.password });
      if (!error && s.user) {
        const uid = s.user.id;
        const up = async (file: File, name: string) => {
          const ext = file.name.split(".").pop() || "jpg";
          const path = `${uid}/${name}-${crypto.randomUUID()}.${ext}`;
          const { error: uErr } = await supabase.storage.from("cadastros").upload(path, file, { contentType: file.type });
          return uErr ? null : path;
        };
        const [photo_path, document_path] = await Promise.all([up(photo, "foto"), up(doc, "documento")]);
        await supabase.from("professional_applications").update({ photo_path, document_path }).eq("user_id", uid);
        if (!photo_path || !document_path) toast.error("O cadastro foi criado, mas um dos arquivos não subiu. A supervisão pode pedir de novo.");
      }
      setDone(true);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Shell>
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" />
          <h1 className="mt-3 text-2xl font-bold text-wine">Cadastro enviado!</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A supervisão da Anjo Host vai analisar suas informações. Assim que for aprovado, você entra com o
            e-mail e a senha que acabou de criar.
          </p>
          <Button className="mt-6 rounded-full" onClick={() => navigate({ to: "/limpezas/painel" })}>Ver situação do cadastro</Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <Link to="/limpezas/cadastro" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Voltar
      </Link>
      <div className="eyebrow mt-4">Cadastro de profissionais</div>
      <h1 className="text-3xl font-bold text-wine">{KIND_TITLE[kind]}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Preencha seus dados e crie seu acesso. A liberação acontece depois da aprovação da Anjo Host.</p>

      <form onSubmit={submit} className="mt-6 space-y-8">
        <input type="text" name="website" value={f.website} onChange={set("website")} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />

        {kind === "maintenance" && (
          <div className="flex gap-2">
            <Chip on={personType === "pf"} onClick={() => setPersonType("pf")}>Profissional autônomo</Chip>
            <Chip on={personType === "pj"} onClick={() => setPersonType("pj")}>Empresa (lavanderia, chaveiro, etc.)</Chip>
          </div>
        )}

        {kind === "cleaner" && (
          <div className="space-y-1.5">
            <Label>Como você trabalha?</Label>
            <div className="flex flex-wrap gap-2">
              <Chip on={taxType === "cpf"} onClick={() => setTaxType("cpf")}>Pessoa física (CPF)</Chip>
              <Chip on={taxType === "mei"} onClick={() => setTaxType("mei")}>MEI (tenho CNPJ)</Chip>
            </div>
          </div>
        )}

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-display text-lg font-bold">Dados básicos</legend>
          {isPj && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Nome da empresa</Label>
              <Input required value={f.companyName} onChange={set("companyName")} />
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label>{isPj ? "Nome do responsável" : "Nome completo"}</Label>
            <Input required value={f.fullName} onChange={set("fullName")} />
          </div>
          <div className="space-y-1.5">
            <Label>{isPj ? "CNPJ" : "CPF"}</Label>
            <Input required inputMode="numeric" value={f.documentNumber} onChange={set("documentNumber")} placeholder={isPj ? "00.000.000/0000-00" : "000.000.000-00"} />
          </div>
          {kind === "cleaner" && taxType === "mei" && (
            <div className="space-y-1.5">
              <Label>CNPJ do MEI</Label>
              <Input required inputMode="numeric" value={f.meiCnpj} onChange={set("meiCnpj")} placeholder="00.000.000/0000-00" />
            </div>
          )}
          {kind === "cleaner" && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Endereço completo (vai no contrato)</Label>
              <Input required value={f.address} onChange={set("address")} placeholder="Rua, número, bairro, cidade" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Telefone / WhatsApp</Label>
            <Input required type="tel" value={f.phone} onChange={set("phone")} placeholder="(21) 99999-9999" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>E-mail (será seu login)</Label>
            <Input required type="email" value={f.email} onChange={set("email")} />
          </div>
          <div className="space-y-1.5">
            <Label>Crie uma senha</Label>
            <Input required type="password" minLength={6} value={f.password} onChange={set("password")} />
          </div>
          <div className="space-y-1.5">
            <Label>Repita a senha</Label>
            <Input required type="password" minLength={6} value={f.password2} onChange={set("password2")} />
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="mb-3 font-display text-lg font-bold">Região e disponibilidade</legend>
          <div className="space-y-1.5">
            <Label>Bairros onde atende</Label>
            <Input required value={f.regions} onChange={set("regions")} placeholder="Ex.: Copacabana, Ipanema, Botafogo" />
          </div>
          <div className="space-y-1.5">
            <Label>Dias</Label>
            <div className="flex flex-wrap gap-2">{DAYS.map((d) => <Chip key={d} on={days.includes(d)} onClick={() => setDays(toggle(days, d))}>{d}</Chip>)}</div>
          </div>
          <div className="space-y-1.5">
            <Label>Turnos</Label>
            <div className="flex flex-wrap gap-2">{SHIFTS.map((d) => <Chip key={d} on={shifts.includes(d)} onClick={() => setShifts(toggle(shifts, d))}>{d}</Chip>)}</div>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="mb-3 font-display text-lg font-bold">Experiência e serviços</legend>
          <div className="space-y-1.5">
            <Label>Serviços que faz</Label>
            <div className="flex flex-wrap gap-2">{SERVICES[kind].map((s) => <Chip key={s} on={services.includes(s)} onClick={() => setServices(toggle(services, s))}>{s}</Chip>)}</div>
          </div>
          <div className="space-y-1.5">
            <Label>Tempo de experiência</Label>
            <div className="flex flex-wrap gap-2">{YEARS.map((y) => <Chip key={y} on={f.years === y} onClick={() => setF({ ...f, years: y })}>{y}</Chip>)}</div>
          </div>
          <div className="space-y-1.5">
            <Label>Conte um pouco da sua experiência (opcional)</Label>
            <Textarea rows={3} maxLength={1200} value={f.experience} onChange={set("experience")} placeholder="Onde já trabalhou, tipo de imóvel, referências…" />
          </div>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-display text-lg font-bold">Documentos e foto</legend>
          <div className="space-y-1.5">
            <Label>{isPj ? "Logo ou foto do responsável" : "Sua foto"}</Label>
            <Input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </div>
          <div className="space-y-1.5">
            <Label>{isPj ? "Cartão CNPJ ou contrato social" : "Documento (RG ou CNH)"}</Label>
            <Input type="file" accept="image/*,application/pdf" onChange={(e) => setDoc(e.target.files?.[0] ?? null)} />
          </div>
        </fieldset>

        <Button type="submit" size="lg" className="w-full rounded-full" disabled={busy}>
          {busy ? "Enviando…" : "Enviar cadastro e criar acesso"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Já tem cadastro? <Link to="/limpezas/auth" className="font-semibold text-wine underline">Entrar</Link>
        </p>
      </form>
    </Shell>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <Link to="/limpezas" className="mb-6 flex justify-center">
          <img src={logo} alt="Anjo Host" className="object-contain h-16 w-auto" />
        </Link>
        <div className="panel shadow-soft p-6 md:p-8">{children}</div>
      </div>
    </div>
  );
}
