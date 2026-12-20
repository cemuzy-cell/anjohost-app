import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Crown, Eye, EyeOff, KeyRound, ShieldCheck, UserPlus, Wand2 } from "lucide-react";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { AppShell } from "@/modules/atendimento/components/inbox/app-shell";
import { ZapiCard } from "@/modules/atendimento/components/inbox/zapi-card";
import { initials, meQuery, profilesQuery, rolesQuery } from "@/modules/atendimento/lib/inbox-data";
import {
  LEVELS,
  canBlock,
  canChangeLevel,
  canEditCredentials,
  creatableLevels,
  levelLabel,
  levelOf,
  type Level,
} from "@/modules/atendimento/lib/access-levels";
import { createTeamMember, setTeamMemberLevel, updateTeamMemberCredentials } from "@/modules/atendimento/lib/team.functions";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Label } from "@/modules/atendimento/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/atendimento/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/atendimento/components/ui/dialog";

export const Route = createFileRoute("/atendimento/_authenticated/equipe")({
  head: () => ({
    meta: [
      { title: "Equipe · Anjo Host Atendimento" },
      { name: "description", content: "Equipe da Anjo Host: níveis de acesso, cadastros, aprovações e conversas por pessoa." },
      { property: "og:title", content: "Equipe · Anjo Host Atendimento" },
      { property: "og:description", content: "Equipe da Anjo Host: níveis de acesso, cadastros, aprovações e conversas por pessoa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: profiles } = useQuery(profilesQuery);
  const { data: roles } = useQuery(rolesQuery);
  const changeLevel = useServerFn(setTeamMemberLevel);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string; email: string } | null>(null);
  const { data: load } = useQuery({
    queryKey: ["conversations", "load"],
    queryFn: async () => {
      const [{ data: convs }, { data: sent }] = await Promise.all([
        supabase.from("conversations").select("assigned_to").eq("status", "aberta").not("assigned_to", "is", null),
        supabase
          .from("messages")
          .select("sent_by")
          .not("sent_by", "is", null)
          .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString())
          .limit(5000),
      ]);
      const open = new Map<string, number>();
      for (const c of convs ?? []) open.set(c.assigned_to!, (open.get(c.assigned_to!) ?? 0) + 1);
      const replies = new Map<string, number>();
      for (const m of sent ?? []) replies.set(m.sent_by!, (replies.get(m.sent_by!) ?? 0) + 1);
      return { open, replies };
    },
  });

  const levels = useMemo(() => {
    const byUser = new Map<string, string[]>();
    for (const r of roles ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);
    return new Map([...byUser].map(([id, rs]) => [id, levelOf(rs)]));
  }, [roles]);
  const levelFor = (id: string): Level => levels.get(id) ?? "operador";
  const myLevel = me?.level;
  const canAdd = creatableLevels(myLevel).length > 0;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["profiles"] });
    qc.invalidateQueries({ queryKey: ["roles"] });
  };

  const setApproved = async (id: string, approved: boolean) => {
    const { error } = await supabase.from("profiles").update({ approved }).eq("id", id);
    if (error) toast.error(error.message);
    else toast.success(approved ? "Acesso liberado" : "Acesso bloqueado");
    refresh();
  };

  const onLevel = async (id: string, name: string, level: Level) => {
    if (level === "master" && !window.confirm(`Tornar ${name} Master? Depois disso ninguém consegue bloquear ou rebaixar essa pessoa pelo app.`)) return;
    const r = await changeLevel({ data: { userId: id, level } });
    if (r.ok) toast.success(`${name} agora é ${levelLabel(level)}`);
    else toast.error(r.error);
    refresh();
  };

  const pending = (profiles ?? []).filter((p) => !p.approved);
  const active = (profiles ?? []).filter((p) => p.approved);

  return (
    <AppShell>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-semibold">Equipe</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Quem atende, quantas conversas cada um tem agora e quantas respostas enviou nos últimos 7 dias.
              </p>
            </div>
            {canAdd && (
              <Button onClick={() => setCreateOpen(true)}>
                <UserPlus />
                Cadastrar pessoa
              </Button>
            )}
          </div>

          {canAdd && (
            <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {LEVELS.map((l) => (
                <div key={l.id} className="rounded-lg border bg-card px-3 py-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <LevelIcon level={l.id} />
                    {l.label}
                  </p>
                  <p className="text-xs text-muted-foreground">{l.hint}</p>
                </div>
              ))}
            </div>
          )}

          {me?.isAdmin && pending.length > 0 && (
            <section className="mt-8">
              <h2 className="text-sm font-semibold tracking-wide text-primary uppercase">Aguardando aprovação</h2>
              <ul className="mt-3 divide-y rounded-xl border bg-card">
                {pending.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.full_name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.email} · {levelLabel(levelFor(p.id))}
                      </p>
                    </div>
                    {canBlock(myLevel, levelFor(p.id), p.id === me.id) && (
                      <Button size="sm" onClick={() => setApproved(p.id, true)}>
                        Aprovar
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-8">
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Pessoas com acesso</h2>
            <ul className="mt-3 divide-y rounded-xl border bg-card">
              {active.map((p) => {
                const lvl = levelFor(p.id);
                const self = p.id === me?.id;
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <Avatar name={p.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-medium">
                        {p.full_name}
                        {self && <span className="text-xs text-muted-foreground">(você)</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{p.email}</p>
                    </div>
                    <Stat label="Conversas abertas" value={load?.open.get(p.id) ?? 0} />
                    <Stat label="Respostas 7 dias" value={load?.replies.get(p.id) ?? 0} />
                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      {canChangeLevel(myLevel, lvl, self) ? (
                        <Select value={lvl} onValueChange={(v) => onLevel(p.id, p.full_name, v as Level)}>
                          <SelectTrigger className="h-8 w-36" aria-label={`Nível de ${p.full_name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {LEVELS.map((l) => (
                              <SelectItem key={l.id} value={l.id}>
                                {l.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <LevelBadge level={lvl} />
                      )}
                      {canEditCredentials(myLevel, lvl, self) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing({ id: p.id, name: p.full_name, email: p.email ?? "" })}
                          aria-label={`Alterar e-mail ou senha de ${p.full_name}`}
                        >
                          <KeyRound />
                          Acesso
                        </Button>
                      )}
                      {canBlock(myLevel, lvl, self) && (
                        <Button size="sm" variant="ghost" onClick={() => setApproved(p.id, false)}>
                          Bloquear
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {me?.isAdmin && <ZapiCard />}
        </div>
      </div>
      {canAdd && (
        <CreateMemberDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          allowed={creatableLevels(myLevel)}
          onCreated={refresh}
        />
      )}
      <EditAccessDialog member={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </AppShell>
  );
}

function EditAccessDialog({
  member,
  onClose,
  onSaved,
}: {
  member: { id: string; name: string; email: string } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const update = useServerFn(updateTeamMemberCredentials);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);

  if (member && member.id !== lastId) {
    setLastId(member.id);
    setEmail(member.email);
    setPassword("");
    setShow(false);
  }

  const generate = () => {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const buf = new Uint32Array(10);
    crypto.getRandomValues(buf);
    setPassword(Array.from(buf, (n) => chars[n % chars.length]).join(""));
    setShow(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    const newEmail = email.trim().toLowerCase();
    const emailChanged = newEmail !== (member.email ?? "").toLowerCase();
    if (!emailChanged && !password) {
      toast.error("Mude o e-mail ou digite uma nova senha.");
      return;
    }
    setBusy(true);
    try {
      const r = await update({
        data: { userId: member.id, ...(emailChanged ? { email: newEmail } : {}), ...(password ? { password } : {}) },
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const what = emailChanged && password ? "E-mail e senha alterados" : emailChanged ? "E-mail alterado" : "Senha alterada";
      toast.success(`${what} para ${member.name}. Passe os novos dados para a pessoa entrar.`);
      onSaved();
      setLastId(null);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!member}
      onOpenChange={(v) => {
        if (!v) {
          setLastId(null);
          onClose();
        }
      }}
    >
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Alterar acesso de {member?.name}</DialogTitle>
            <DialogDescription>
              Troque o e-mail de entrada e/ou defina uma nova senha. Deixe a senha em branco para manter a atual.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="edit-email">E-mail</Label>
            <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-pass">Nova senha</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="edit-pass"
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  maxLength={72}
                  placeholder="Manter a senha atual"
                  className="pr-9"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                  aria-label={show ? "Esconder senha" : "Mostrar senha"}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="button" variant="outline" onClick={generate}>
                <Wand2 />
                Gerar
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Pelo menos 8 caracteres.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => { setLastId(null); onClose(); }}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


function CreateMemberDialog({
  open,
  onOpenChange,
  allowed,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  allowed: Level[];
  onCreated: () => void;
}) {
  const create = useServerFn(createTeamMember);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [level, setLevel] = useState<Level>("operador");
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFullName("");
    setEmail("");
    setPassword("");
    setShow(false);
    setLevel("operador");
  };

  const generate = () => {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const buf = new Uint32Array(10);
    crypto.getRandomValues(buf);
    setPassword(Array.from(buf, (n) => chars[n % chars.length]).join(""));
    setShow(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (level === "master" && !window.confirm("Criar um novo Master? Ninguém consegue bloquear ou rebaixar um Master pelo app.")) return;
    setBusy(true);
    try {
      const r = await create({ data: { fullName, email, password, level } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`${fullName} cadastrado como ${levelLabel(level)}. Passe o e-mail e a senha para a pessoa entrar.`);
      onCreated();
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível cadastrar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Cadastrar pessoa</DialogTitle>
            <DialogDescription>
              A conta já entra liberada. Passe o e-mail e a senha para a pessoa; ela pode trocar a senha depois em
              “Esqueci a senha”.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="new-name">Nome</Label>
            <Input id="new-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-email">E-mail</Label>
            <Input id="new-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-pass">Senha inicial</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="new-pass"
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
                  aria-label={show ? "Esconder senha" : "Mostrar senha"}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="button" variant="outline" onClick={generate}>
                <Wand2 />
                Gerar
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Pelo menos 8 caracteres.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Nível</Label>
            <Select value={level} onValueChange={(v) => setLevel(v as Level)}>
              <SelectTrigger aria-label="Nível">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.filter((l) => allowed.includes(l.id)).map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{LEVELS.find((l) => l.id === level)?.hint}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Cadastrando…" : "Cadastrar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LevelIcon({ level }: { level: Level }) {
  if (level === "demo") return <Eye className="size-4 text-muted-foreground" />;
  if (level === "master") return <Crown className="size-4 text-primary" />;
  if (level === "supervisao") return <ShieldCheck className="size-4 text-primary" />;
  return null;
}

function LevelBadge({ level }: { level: Level }) {
  return (
    <span
      className={
        level === "master"
          ? "flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary-foreground uppercase"
          : "flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold tracking-wide text-secondary-foreground uppercase"
      }
    >
      {level === "master" ? <Crown className="size-3" /> : level === "supervisao" ? <ShieldCheck className="size-3" /> : null}
      {levelLabel(level)}
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <div className="flex size-9 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
      {initials(name)}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="w-24 text-center">
      <p className="font-display text-lg font-semibold">{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}
