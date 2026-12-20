import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Crown, KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { meQuery, teamQuery, type TeamMember } from "@/modules/operacao/lib/data";
import {
  createTeamAccount,
  updateTeamAccount,
  type CreateAccountInput,
  type UpdateAccountInput,
} from "@/modules/operacao/lib/team.functions";
import {
  ROLE_LABEL,
  TEAM_LABEL,
  TEAM_ORDER,
  WORK_HOUR_OPTIONS,
  assignableRoles,
  canManageRole,
  isFrontline,
  isManager,
  isValidWorkHours,
  presenceOf,
  shiftHoursLabel,
  type Presence,
  type AppRole,
  type StaffTeam,
} from "@/modules/operacao/lib/constants";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/operacao/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";

export const Route = createFileRoute("/operacao/_authenticated/equipe")({
  head: () => ({ meta: [{ title: "Equipe · Operação Dia e Noite" }] }),
  component: EquipePage,
});

type Hours = { start: number | null; end: number | null };
type Access = { role: AppRole | "none"; team: StaffTeam | null; hours: Hours };

const DEFAULT_INTERMEDIATE: Hours = { start: 8, end: 14 };
const hourLabel = (h: number) => `${String(h).padStart(2, "0")}h`;

function EquipePage() {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: team = [], isLoading } = useQuery({ ...teamQuery, refetchInterval: 60_000 });
  const [open, setOpen] = useState<null | AppRole>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const now = useNow(30_000);

  const setAccess = useMutation({
    mutationFn: async ({ userId, role, team: t, hours }: Access & { userId: string }): Promise<"cancelled" | void> => {
      const current = team.find((m) => m.id === userId);
      if (role === "master" && current?.role !== "master") {
        const ok = window.confirm(
          `Tornar ${current?.full_name || current?.email || "esta pessoa"} Master? Terá acesso total, inclusive criar e remover acessos.`,
        );
        if (!ok) return "cancelled" as const;
      }
      if (role === "none") {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", userId);
        if (error) throw error;
        return;
      }
      if (!isValidWorkHours(hours.start, hours.end)) {
        throw new Error("A entrada precisa ser antes da saída, entre 08h e 22h.");
      }
      const keepHours = role !== "master";
      const { error } = await supabase.from("user_roles").upsert(
        {
          user_id: userId,
          role,
          team: isFrontline(role) ? t : null,
          work_start: keepHours ? hours.start : null,
          work_end: keepHours ? hours.end : null,
        },
        { onConflict: "user_id,role" },
      );
      if (error) throw error;
    },
    onSuccess: (r) => {
      if (r === "cancelled") return;
      qc.invalidateQueries({ queryKey: ["team"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Acesso atualizado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!me || !isManager(me.role)) {
    return <Empty text="Apenas Master e Supervisores podem gerenciar a equipe." />;
  }
  const actor = me.role;
  const isMasterActor = actor === "master";

  const managers = team.filter((t) => t.role === "master" || t.role === "supervisor");
  const frontline = team.filter((t) => isFrontline(t.role));
  const noAccess = team.filter((t) => !t.role);
  const sections: { title: string; people: TeamMember[]; always?: boolean }[] = [
    { title: "Master e Supervisoras", people: managers },
    ...TEAM_ORDER.map((k) => ({
      title: `Equipe ${TEAM_LABEL[k]}`,
      people: frontline.filter((o) => o.team === k),
      always: true,
    })),
    { title: "Operadores e estagiários sem equipe", people: frontline.filter((o) => !o.team) },
    { title: "Sem acesso", people: noAccess },
  ];

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <PageHeader
        title="Equipe"
        subtitle={
          isMasterActor
            ? `Expediente das ${shiftHoursLabel("day")}. Operadores e estagiários escolhem o turno ao entrar (manhã, tarde ou híbrido) e podem ter horário intermediário entre 08h e 22h`
            : "Como Supervisora, você cria e altera acessos, e-mails e senhas de operadores e estagiários"
        }
        action={
          <div className="flex flex-wrap gap-2">
            {isMasterActor ? (
              <Button variant="outline" onClick={() => setOpen("master")}>
                <Crown /> Criar Master
              </Button>
            ) : null}
            <Button variant="brand" onClick={() => setOpen("operador")}>
              <UserPlus /> Criar acesso
            </Button>
          </div>
        }
      />


      {!isLoading ? <ActiveUsersPanel team={team} now={now} /> : null}

      {isLoading ? (
        <Empty text="Carregando…" />
      ) : (
        <div className="space-y-6">
          {sections
            .filter((s) => s.people.length > 0 || s.always)
            .map((s) => (
              <section key={s.title}>
                <h2 className="mb-2 flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {s.title}
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-foreground">
                    {s.people.length}
                  </span>
                </h2>
                {s.people.length === 0 ? (
                  <Empty text="Ninguém nesta equipe ainda." />
                ) : (
                  <div className="divide-y rounded-2xl border bg-card">
                    {s.people.map((t) => (
                      <MemberRow
                        key={t.id}
                        member={t}
                        isMe={t.id === me.id}
                        actor={actor}
                        now={now}
                        onEditLogin={() => setEditing(t)}
                        onChange={(patch) =>
                          setAccess.mutate({
                            userId: t.id,
                            role: t.role ?? "none",
                            team: t.team,
                            hours: { start: t.work_start, end: t.work_end },
                            ...patch,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}
        </div>
      )}

      <CreateAccountDialog
        key={open ?? "closed"}
        open={open !== null}
        actor={actor}
        initialRole={open ?? "operador"}
        onOpenChange={(v) => !v && setOpen(null)}
      />
      <EditAccountDialog
        key={editing?.id ?? "none"}
        member={editing}
        onOpenChange={(v) => !v && setEditing(null)}
      />
    </div>
  );
}

function useNow(every: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

function seenLabel(lastSeen: string | null, presence: Presence, now: number) {
  if (presence === "online") return "Online agora";
  if (!lastSeen) return "Nunca acessou";
  return `Visto há ${formatDistanceToNowStrict(new Date(lastSeen), { locale: ptBR, addSuffix: false })}`;
}

function PresenceDot({ presence }: { presence: Presence }) {
  return (
    <span
      aria-hidden
      className={
        presence === "online"
          ? "size-2.5 shrink-0 rounded-full bg-status-done ring-4 ring-status-done/20"
          : presence === "recente"
            ? "size-2.5 shrink-0 rounded-full bg-primary/60"
            : "size-2.5 shrink-0 rounded-full bg-muted-foreground/30"
      }
    />
  );
}

/** Who is using the app right now and who accessed in the last 24h. */
function ActiveUsersPanel({ team, now }: { team: TeamMember[]; now: number }) {
  const withAccess = team.filter((t) => t.role);
  const rows = withAccess
    .map((t) => ({ t, p: presenceOf(t.last_seen_at, now) }))
    .sort((a, b) => (b.t.last_seen_at ?? "").localeCompare(a.t.last_seen_at ?? ""));
  const online = rows.filter((r) => r.p === "online");
  const recent = rows.filter((r) => r.p === "recente");
  return (
    <section className="mb-6 rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold">Usuários ativos</h2>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-status-done/15 px-3 py-1 font-semibold text-status-done">
            {online.length} online agora
          </span>
          <span className="rounded-full bg-secondary px-3 py-1">{recent.length} nas últimas 24h</span>
          <span className="rounded-full bg-secondary px-3 py-1">{withAccess.length} com acesso</span>
        </div>
      </div>
      {online.length + recent.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Ninguém acessou nas últimas 24 horas.</p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...online, ...recent].map(({ t, p }) => (
            <li key={t.id} className="flex items-center gap-3 rounded-xl border bg-background px-3 py-2">
              <PresenceDot presence={p} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{t.full_name || t.email}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {t.role ? ROLE_LABEL[t.role] : ""}
                  {t.team ? ` · ${TEAM_LABEL[t.team]}` : ""} · {seenLabel(t.last_seen_at, p, now)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MemberRow({
  member: t,
  isMe,
  actor,
  now,
  onChange,
  onEditLogin,
}: {
  member: TeamMember;
  isMe: boolean;
  actor: AppRole;
  now: number;
  onChange: (patch: Partial<Access>) => void;
  onEditLogin: () => void;
}) {
  const presence = presenceOf(t.last_seen_at, now);
  const roles = assignableRoles(actor);
  // People without access can be given one of the roles this person may assign.
  const canEditAccess = !isMe && (canManageRole(actor, t.role) || (!t.role && roles.length > 0));
  const canEditLogin = !isMe && canManageRole(actor, t.role);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-semibold">
          <PresenceDot presence={presence} />
          {t.full_name || "Sem nome"}
          {isMe ? <ShieldCheck className="size-4 text-primary" /> : null}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {t.email} · {seenLabel(t.last_seen_at, presence, now)}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canEditAccess && t.role && t.role !== "master" ? (
          <HoursPicker
            value={{ start: t.work_start, end: t.work_end }}
            onChange={(hours) => onChange({ hours })}
          />
        ) : null}
        {canEditAccess && isFrontline(t.role) ? (
          <Select
            value={t.team ?? "none"}
            onValueChange={(v) => onChange({ team: v === "none" ? null : (v as StaffTeam) })}
          >
            <SelectTrigger className="w-[140px]" aria-label="Equipe">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem equipe</SelectItem>
              {TEAM_ORDER.map((k) => (
                <SelectItem key={k} value={k}>
                  {TEAM_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {canEditAccess ? (
          <Select value={t.role ?? "none"} onValueChange={(v) => onChange({ role: v as AppRole | "none" })}>
            <SelectTrigger className="w-[150px]" aria-label="Cargo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem acesso</SelectItem>
              {roles.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
            {t.role ? ROLE_LABEL[t.role] : "Sem acesso"}
          </span>
        )}
        {canEditLogin ? (
          <Button variant="outline" size="sm" onClick={onEditLogin}>
            <KeyRound /> E-mail e senha
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Daily shift choice (no custom hours) or an intermediate start/end between 08h and 22h. */
function HoursPicker({ value, onChange }: { value: Hours; onChange: (h: Hours) => void }) {
  const intermediate = value.start !== null && value.end !== null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={intermediate ? "intermediario" : "turno_do_dia"}
        onValueChange={(v) => onChange(v === "turno_do_dia" ? { start: null, end: null } : DEFAULT_INTERMEDIATE)}
      >
        <SelectTrigger className="w-[170px]" aria-label="Jornada">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="turno_do_dia">Turno do dia</SelectItem>
          <SelectItem value="intermediario">Intermediário</SelectItem>
        </SelectContent>
      </Select>
      {intermediate ? (
        <>
          <HourSelect
            label="Entrada"
            value={value.start!}
            options={WORK_HOUR_OPTIONS.slice(0, -1)}
            onChange={(start) => onChange({ start, end: value.end })}
          />
          <span className="text-xs text-muted-foreground">às</span>
          <HourSelect
            label="Saída"
            value={value.end!}
            options={WORK_HOUR_OPTIONS.slice(1)}
            onChange={(end) => onChange({ start: value.start, end })}
          />
        </>
      ) : null}
    </div>
  );
}

function HourSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: number[];
  onChange: (h: number) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-[82px]" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((h) => (
          <SelectItem key={h} value={String(h)}>
            {hourLabel(h)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CreateAccountDialog({
  open,
  actor,
  initialRole,
  onOpenChange,
}: {
  open: boolean;
  actor: AppRole;
  initialRole: AppRole;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const create = useServerFn(createTeamAccount);
  const [role, setRole] = useState<AppRole>(initialRole);
  const [team, setTeam] = useState<StaffTeam>("centro");
  const [hours, setHours] = useState<Hours>({ start: null, end: null });

  const mutation = useMutation({
    mutationFn: (input: CreateAccountInput) => create({ data: input }),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      qc.invalidateQueries({ queryKey: ["team"] });
      toast.success("Acesso criado. Passe o e-mail e a senha para a pessoa.");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    if (password.length < 8) {
      toast.error("A senha precisa de pelo menos 8 caracteres");
      return;
    }
    const h = role === "master" ? { start: null, end: null } : hours;
    if (!isValidWorkHours(h.start, h.end)) {
      toast.error("A entrada precisa ser antes da saída, entre 08h e 22h.");
      return;
    }
    mutation.mutate({
      fullName: String(fd.get("fullName") ?? ""),
      email: String(fd.get("email") ?? ""),
      password,
      role,
      team: isFrontline(role) ? team : null,
      workStart: h.start,
      workEnd: h.end,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{role === "master" ? "Criar Master" : "Criar acesso"}</DialogTitle>
          <DialogDescription>
            A pessoa entra com este e-mail e senha. Ninguém consegue criar conta sozinho.
          </DialogDescription>
        </DialogHeader>
        <form id="account-form" onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="fullName">Nome completo</Label>
            <Input id="fullName" name="fullName" required minLength={2} maxLength={100} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" name="email" type="email" required autoComplete="off" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="password">Senha inicial</Label>
            <Input id="password" name="password" type="text" required minLength={8} autoComplete="new-password" />
          </div>
          <div className="space-y-1.5">
            <Label>Cargo</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {assignableRoles(actor).map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isFrontline(role) ? (
            <div className="space-y-1.5">
              <Label>Equipe</Label>
              <Select value={team} onValueChange={(v) => setTeam(v as StaffTeam)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_ORDER.map((k) => (
                    <SelectItem key={k} value={k}>
                      {TEAM_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {role === "master" ? (
            <p className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm sm:col-span-2">
              O Master tem acesso total: vê tudo, cria e remove acessos e também pode criar outros Masters.
            </p>
          ) : null}
          {role !== "master" ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Jornada</Label>
              <HoursPicker value={hours} onChange={setHours} />
            </div>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="account-form" variant="brand" disabled={mutation.isPending}>
            {mutation.isPending ? "Criando…" : "Criar acesso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change another person's name, login e-mail or password (Master: anyone; Supervisor: operators/interns). */
function EditAccountDialog({
  member,
  onOpenChange,
}: {
  member: TeamMember | null;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const update = useServerFn(updateTeamAccount);
  const mutation = useMutation({
    mutationFn: (input: UpdateAccountInput) => update({ data: input }),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      qc.invalidateQueries({ queryKey: ["team"] });
      toast.success("Acesso alterado. Passe o novo e-mail ou senha para a pessoa.");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!member) return null;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!member) return;
    const fd = new FormData(e.currentTarget);
    const fullName = String(fd.get("fullName") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    const input: UpdateAccountInput = { userId: member.id };
    if (fullName && fullName !== member.full_name) input.fullName = fullName;
    if (email && email !== member.email.toLowerCase()) input.email = email;
    if (password) {
      if (password.length < 8) {
        toast.error("A nova senha precisa de pelo menos 8 caracteres");
        return;
      }
      input.password = password;
    }
    if (!input.fullName && !input.email && !input.password) {
      toast.info("Nada foi alterado.");
      return;
    }
    mutation.mutate(input);
  }

  return (
    <Dialog open onOpenChange={(v) => !mutation.isPending && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Alterar acesso</DialogTitle>
          <DialogDescription>
            {member.full_name || member.email}
            {member.role ? ` · ${ROLE_LABEL[member.role]}` : ""}. A pessoa passa a entrar com o novo e-mail e/ou
            senha.
          </DialogDescription>
        </DialogHeader>
        <form id="edit-account-form" onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-fullName">Nome completo</Label>
            <Input id="edit-fullName" name="fullName" defaultValue={member.full_name} minLength={2} maxLength={100} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-email">E-mail de acesso</Label>
            <Input id="edit-email" name="email" type="email" defaultValue={member.email} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-password">Nova senha</Label>
            <Input
              id="edit-password"
              name="password"
              type="text"
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              placeholder="Deixe em branco para manter a atual"
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="edit-account-form" variant="brand" disabled={mutation.isPending}>
            {mutation.isPending ? "Salvando…" : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
