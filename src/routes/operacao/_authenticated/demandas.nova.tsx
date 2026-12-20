import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowRightLeft, CornerDownRight, DoorOpen, HardHat, Home, Store } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { checkinQuery, demandQuery, meQuery, teamQuery, type Checkin, type Demand, type Provider } from "@/modules/operacao/lib/data";
import {
  ACCESS_LABEL,
  CATEGORY_HINT,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  FORWARD_SHORT_LABEL,
  OUTCOME_LABEL,
  PRIORITY_LABEL,
  STORE_LABEL,
  SUBCATEGORIES,
  TEAM_ORDER,
  currentShift,
  forwardOnRegister,
  hasAccessFields,
  hasPhotos,
  hasProviderFields,
  hasStoreOption,
  hasWhatsAppCopy,
  isManager,
  isStayingNow,
  needsAccessTime,
  isValidPhone,
  outcomeTargetCategory,
  shiftHoursLabel,
  SHIFTS,
  type DemandAccess,
  type DemandCategory,
  type DemandPriority,
  type ShiftKind,
  type StaffTeam,
} from "@/modules/operacao/lib/constants";

type ForwardTarget = ReturnType<typeof forwardOnRegister>[number];
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { AccessChooser, ApartmentPicker, GuestChooser, type ApartmentValue } from "@/modules/operacao/components/stay-picker";
import { ProviderPicker } from "@/modules/operacao/components/provider-picker";
import { PhotoPicker } from "@/modules/operacao/components/demand-photos";
import { GuestPhone } from "@/modules/operacao/components/guest-phone";
import { copyDemandPhotos, uploadDemandPhotos } from "@/modules/operacao/lib/photos";
import { canEditDemand, demandChanges } from "@/modules/operacao/lib/demand-edit";
import { AiTextField, aiContext } from "@/modules/operacao/components/ai-text-field";
import { isoToRioInput, rioInputToIso } from "@/modules/operacao/lib/checkin-rules";
import { CATEGORY_ICON } from "@/modules/operacao/components/badges";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import { Label } from "@/modules/operacao/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";
import { cn } from "@/modules/operacao/lib/utils";

const categoryEnum = z.enum([
  "atendimento",
  "manutencao",
  "utilidades",
  "proprietario",
  "mao_de_obra",
  "diversas",
]);

const forwardEnum = z.enum(["repassada_manutencao", "repassada_especializado"]);

export const Route = createFileRoute("/operacao/_authenticated/demandas/nova")({
  validateSearch: z.object({
    categoria: categoryEnum.optional(),
    hospede: z.string().max(200).optional(),
    imovel: z.string().max(200).optional(),
    origem: z.string().uuid().optional(),
    reserva: z.string().uuid().optional(),
    desfecho: forwardEnum.optional(),
    resultado: z.string().max(2000).optional(),
    editar: z.string().uuid().optional(),
  }),
  head: () => ({ meta: [{ title: "Nova demanda · Operação Dia e Noite" }] }),
  component: NovaDemanda,
});

const schema = z.object({
  title: z.string().trim().min(3, "Descreva o título (mín. 3 letras)").max(200),
  description: z.string().trim().max(4000),
  provider_name: z.string().trim().max(200).optional(),
  provider_company: z.string().trim().max(200).optional(),
  provider_phone: z
    .string()
    .trim()
    .max(30)
    .refine(isValidPhone, "Celular inválido — use DDD + número")
    .optional(),
  origin_result: z.string().trim().max(2000).optional(),
});

function NovaDemanda() {
  const search = Route.useSearch();
  const origin = useQuery({ ...demandQuery(search.origem ?? ""), enabled: !!search.origem });
  const stay = useQuery({ ...checkinQuery(search.reserva ?? ""), enabled: !!search.reserva });
  const edit = useQuery({ ...demandQuery(search.editar ?? ""), enabled: !!search.editar });

  if ((search.origem && origin.isLoading) || (search.reserva && stay.isLoading) || (search.editar && edit.isLoading))
    return <Empty text="Carregando…" />;
  const editing = search.editar ? edit.data?.demand ?? null : null;
  if (search.editar && !editing) return <Empty text="Demanda não encontrada." />;
  if (editing && !canEditDemand(editing.status)) return <Empty text="Demanda finalizada não pode ser alterada." />;
  const originDemand = editing ? null : search.origem ? origin.data?.demand ?? null : null;
  if (!editing && search.origem && !originDemand) return <Empty text="Demanda de origem não encontrada." />;

  return (
    <NovaDemandaForm
      key={editing?.id ?? originDemand?.id ?? search.reserva ?? "new"}
      origin={originDemand}
      stay={editing ? null : stay.data ?? null}
      editing={editing}
    />
  );
}

function NovaDemandaForm({
  origin,
  stay,
  editing,
}: {
  origin: Demand | null;
  stay: Checkin | null;
  editing: Demand | null;
}) {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const forwarding = (origin && search.desfecho ? search.desfecho : null) as keyof typeof OUTCOME_LABEL | null;
  const base = editing ?? origin;
  const [category, setCategory] = useState<DemandCategory>(editing?.category ?? search.categoria ?? "atendimento");
  const [subcategory, setSubcategory] = useState<string>(editing?.subcategory ?? "");
  const [priority, setPriority] = useState<DemandPriority>(base?.priority ?? "media");
  const [shift, setShift] = useState<ShiftKind>(editing?.shift ?? "day");
  const [assignee, setAssignee] = useState<string>("none");
  const [apartment, setApartment] = useState<ApartmentValue>({
    listingId: base?.listing_id ?? stay?.listing_id ?? null,
    property: (base?.store ? "" : base?.property) ?? stay?.property ?? search.imovel ?? "",
  });
  const [checkinId, setCheckinId] = useState<string | null>(base?.checkin_id ?? stay?.id ?? null);
  const [guestName, setGuestName] = useState(base?.guest_name ?? stay?.guest_name ?? search.hospede ?? "");
  const [guestPhone, setGuestPhone] = useState<string | null>(base?.guest_phone ?? stay?.guest_phone ?? null);
  const [reservationCode, setReservationCode] = useState(
    base?.reservation_code ?? stay?.confirmation_code ?? "",
  );
  const [access, setAccess] = useState<DemandAccess | null>(
    base?.access_mode ?? (stay ? (isStayingNow(stay.checkin_at, stay.checkout_at) ? "com_hospede" : null) : null),
  );
  const [accessAt, setAccessAt] = useState(base?.access_at ? isoToRioInput(base.access_at) : "");
  const [store, setStore] = useState<StaffTeam | null>(base?.store ?? null);
  const [providerId, setProviderId] = useState<string | null>(editing?.provider_id ?? null);
  const [providerName, setProviderName] = useState(editing?.provider_name ?? "");
  const [providerCompany, setProviderCompany] = useState(editing?.provider_company ?? "");
  const [providerPhone, setProviderPhone] = useState(editing?.provider_phone ?? "");
  const [saveProvider, setSaveProvider] = useState(true);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  const [forwardAfter, setForwardAfter] = useState<ForwardTarget | null>(null);
  const [forwardNote, setForwardNote] = useState("");
  const defaultDescription = editing
    ? editing.description ?? ""
    : origin
    ? [`Repasse da demanda #${origin.code} — ${origin.title}`, origin.description].filter(Boolean).join("\n\n")
    : "";
  const [titleText, setTitleText] = useState(base?.title ?? "");
  const [descText, setDescText] = useState(defaultDescription);

  useEffect(() => {
    if (!editing) setShift(currentShift());
  }, [editing]);

  function chooseCategory(c: DemandCategory) {
    if (c === category) return;
    setCategory(c);
    setSubcategory("");
    setForwardAfter(null);
    if (!hasStoreOption(c)) setStore(null);
  }

  const manager = isManager(me?.role);
  const assignable = manager ? team.filter((t) => t.role) : team.filter((t) => t.id === me?.id);
  const subs = SUBCATEGORIES[category];
  const showProvider = hasProviderFields(category);
  const showStore = hasStoreOption(category);
  const atStore = showStore && store !== null;
  const showAccess = hasAccessFields(category) && !atStore;
  const registerForwards = forwarding || editing ? [] : forwardOnRegister(category);

  function pickProvider(p: Provider | null) {
    setProviderId(p?.id ?? null);
    setProviderName(p?.name ?? "");
    setProviderCompany(p?.company ?? "");
    setProviderPhone(p?.phone ?? "");
  }

  function chooseApartment(v: ApartmentValue) {
    if (v.listingId !== apartment.listingId) {
      setCheckinId(null);
      setGuestName("");
      setGuestPhone(null);
      setReservationCode("");
      setAccess(null);
    }
    setApartment(v);
  }

  function chooseStay(s: Checkin | null) {
    setCheckinId(s?.id ?? null);
    setGuestName(s?.guest_name ?? "");
    setGuestPhone(s?.guest_phone ?? null);
    setReservationCode(s?.confirmation_code ?? "");
    if (s && isStayingNow(s.checkin_at, s.checkout_at) && (!access || access === "sem_hospede")) setAccess("com_hospede");
  }

  const create = useMutation({
    mutationFn: async (values: z.infer<typeof schema>) => {
      const { provider_name, provider_company, provider_phone, origin_result, ...rest } = values;
      let linkedProvider = showProvider ? providerId : null;
      if (showProvider && !linkedProvider && saveProvider && (provider_name ?? "").length >= 2) {
        const { data: p, error: pErr } = await supabase
          .from("service_providers")
          .insert({
            name: provider_name ?? "",
            company: provider_company ?? "",
            phone: provider_phone ?? "",
            specialty: subcategory,
          })
          .select("id")
          .single();
        if (pErr) throw pErr;
        linkedProvider = p.id;
      }
      const fields = {
          ...rest,
          property: atStore && store ? STORE_LABEL[store] : apartment.property.trim().slice(0, 200),
          store: atStore ? store : null,
          listing_id: atStore ? null : apartment.listingId,
          checkin_id: atStore ? null : checkinId,
          guest_name: atStore ? null : guestName.trim().slice(0, 200) || null,
          guest_phone: atStore ? null : guestPhone,
          reservation_code: atStore ? null : reservationCode.trim().slice(0, 100) || null,
          access_mode: showAccess ? access : null,
          access_at: showAccess && needsAccessTime(access) ? rioInputToIso(accessAt) : null,
          category,
          subcategory: subcategory || null,
          priority,
          shift,
          provider_id: linkedProvider,
          provider_name: showProvider ? provider_name || null : null,
          provider_company: showProvider ? provider_company || null : null,
          provider_phone: showProvider ? provider_phone || null : null,
      };
      if (linkedProvider && !providerId) qc.invalidateQueries({ queryKey: ["providers"] });

      if (editing) {
        const changed = demandChanges(editing, fields);
        if (!changed.length) return editing.id;
        const { error: upErr } = await supabase.from("demands").update(fields).eq("id", editing.id);
        if (upErr) throw upErr;
        await supabase
          .from("demand_updates")
          .insert({ demand_id: editing.id, note: `Demanda alterada: ${changed.join(", ")}` });
        return editing.id;
      }

      const { data, error } = await supabase
        .from("demands")
        .insert({
          ...fields,
          assigned_to: assignee === "none" ? null : assignee,
          status: assignee === "none" ? "aberta" : "em_andamento",
          origin_id: origin?.id ?? null,
        })
        .select("id, code")
        .single();
      if (error) throw error;

      if (origin && forwarding) {
        const result = origin_result ?? "";
        const { error: finErr } = await supabase
          .from("demands")
          .update({
            status: "finalizada",
            outcome: forwarding,
            result,
            forwarded_to: data.id,
            finalized_at: new Date().toISOString(),
            finalized_by: me?.id ?? null,
            pending_reason: null,
          })
          .eq("id", origin.id);
        if (finErr) throw finErr;
        await supabase.from("demand_updates").insert([
          {
            demand_id: origin.id,
            note: `${OUTCOME_LABEL[forwarding]} (nova demanda #${data.code}): ${result}`,
            status: "finalizada",
          },
          { demand_id: data.id, note: `Aberta a partir da demanda #${origin.code}` },
        ]);
      }
      if (origin) {
        try {
          await copyDemandPhotos(origin.id, data.id);
        } catch (e) {
          toast.error(`Fotos da demanda #${origin.code} não foram copiadas: ${(e as Error).message}`);
        }
      }
      if (hasPhotos(category) && photoFiles.length) {
        try {
          await uploadDemandPhotos(data.id, photoFiles);
        } catch (e) {
          toast.error(`Demanda salva, mas alguma foto não foi enviada: ${(e as Error).message}`);
        }
      }
      return data.id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["demands"] });
      if (editing) {
        toast.success("Demanda alterada");
        navigate({ to: "/operacao/demandas/$id", params: { id } });
        return;
      }
      const target = forwardAfter ? outcomeTargetCategory(forwardAfter) : null;
      if (forwardAfter && target) {
        toast.success(`Demanda registrada — agora abra a de ${FORWARD_SHORT_LABEL[forwardAfter]}`);
        navigate({
          to: "/operacao/demandas/nova",
          search: {
            origem: id,
            desfecho: forwardAfter,
            categoria: target,
            resultado: forwardNote.trim().slice(0, 2000) || undefined,
          },
        });
        return;
      }
      toast.success(forwarding ? "Demanda repassada e nova demanda aberta" : "Demanda registrada");
      navigate({ to: "/operacao/demandas/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = schema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos"); return; }
    if (subs && !subcategory) { toast.error("Escolha o tipo da demanda"); return; }
    if (showAccess && !access) { toast.error("Informe se o imóvel está com hóspede e como entrar"); return; }
    if (showAccess && needsAccessTime(access) && !rioInputToIso(accessAt)) {
      toast.error("Informe a data e a hora marcadas");
      return;
    }
    if (forwarding && (parsed.data.origin_result ?? "").length < 3) {
      toast.error("Descreva o que foi feito na demanda original");
      return;
    }
    create.mutate(parsed.data);
  }

  function demandContext({ title, desc }: { title?: string; desc?: string }) {
    return aiContext([
      ["Categoria", CATEGORY_LABEL[category]],
      ["Tipo", subcategory],
      ["Local", atStore && store ? STORE_LABEL[store] : apartment.property],
      ["Hóspede", !atStore && guestName],
      ["Acesso", showAccess && access ? ACCESS_LABEL[access] : null],
      ["Prestador", showProvider && [providerName, providerCompany].filter(Boolean).join(" — ")],
      ["Prioridade", PRIORITY_LABEL[priority]],
      ["Demanda de origem", origin ? `#${origin.code} ${origin.title}` : null],
      ["Título", title],
      ["Descrição", desc],
    ]);
  }

  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <PageHeader
        title={editing ? `Alterar demanda #${editing.code}` : forwarding ? OUTCOME_LABEL[forwarding] : "Nova demanda"}
        subtitle={
          editing
            ? "Corrija ou complete as informações. A alteração fica registrada no histórico."
            : forwarding
              ? "Abra a nova demanda para quem vai continuar o atendimento"
              : "Registre tudo o que precisa de acompanhamento"
        }
      />
      <form onSubmit={onSubmit} className="space-y-6">
        {origin && forwarding ? (
          <section className="rounded-2xl border border-primary/40 bg-primary/5 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CornerDownRight className="size-4 text-primary" />
              Demanda de origem{" "}
              <Link to="/operacao/demandas/$id" params={{ id: origin.id }} className="font-mono text-primary hover:underline">
                #{origin.code}
              </Link>
              <span className="truncate font-normal text-muted-foreground">{origin.title}</span>
            </div>
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="origin_result">O que foi feito na demanda original</Label>
              <AiTextField
                field="result"
                id="origin_result"
                name="origin_result"
                rows={3}
                maxLength={2000}
                defaultValue={search.resultado ?? ""}
                context={() =>
                  aiContext([
                    ["Demanda original", `#${origin.code} ${origin.title}`],
                    ["Categoria original", CATEGORY_LABEL[origin.category]],
                    ["Descrição original", origin.description],
                    ["Desfecho", OUTCOME_LABEL[forwarding]],
                  ])
                }
                placeholder="Ex.: Hóspede relatou vazamento, verifiquei e precisa de encanador"
              />
              <p className="text-xs text-muted-foreground">
                Ao registrar, a demanda #{origin.code} será finalizada como "{OUTCOME_LABEL[forwarding]}".
              </p>
            </div>
          </section>
        ) : null}

        <section>
          <Label className="mb-2 block">Categoria</Label>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {CATEGORY_ORDER.map((c) => {
              const Icon = CATEGORY_ICON[c];
              const active = c === category;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => chooseCategory(c)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    active
                      ? "border-primary bg-primary/10"
                      : "bg-card hover:border-primary/40",
                  )}
                >
                  <Icon className="size-4 text-primary" />
                  <div className="mt-2 text-sm font-semibold">{CATEGORY_LABEL[c]}</div>
                  <div className="text-xs text-muted-foreground">{CATEGORY_HINT[c]}</div>
                </button>
              );
            })}
          </div>
        </section>

        {subs ? (
          <section>
            <Label className="mb-2 block">Tipo</Label>
            <div className="flex flex-wrap gap-2">
              {subs.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubcategory(s)}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    subcategory === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card hover:border-primary/40",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {showProvider ? (
          <section className="rounded-2xl border bg-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <HardHat className="size-4 text-primary" /> Atendimento especializado
              </div>
              <Link to="/operacao/prestadores" className="text-xs text-muted-foreground hover:text-primary">
                Ver cadastro de prestadores
              </Link>
            </div>
            <div className="mb-4">
              <ProviderPicker selectedId={providerId} specialty={subcategory || null} onPick={pickProvider} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="provider_name">Nome</Label>
                <Input
                  id="provider_name"
                  name="provider_name"
                  maxLength={200}
                  placeholder="Quem vai atender"
                  value={providerName}
                  readOnly={!!providerId}
                  onChange={(e) => setProviderName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="provider_company">Empresa</Label>
                <Input
                  id="provider_company"
                  name="provider_company"
                  maxLength={200}
                  value={providerCompany}
                  readOnly={!!providerId}
                  onChange={(e) => setProviderCompany(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="provider_phone">Celular</Label>
                <Input
                  id="provider_phone"
                  name="provider_phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={30}
                  placeholder="(21) 99999-9999"
                  value={providerPhone}
                  readOnly={!!providerId}
                  onChange={(e) => setProviderPhone(e.target.value)}
                />
              </div>
            </div>
            {!providerId && providerName.trim().length >= 2 ? (
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={saveProvider}
                  onChange={(e) => setSaveProvider(e.target.checked)}
                />
                Salvar este profissional no cadastro de prestadores
              </label>
            ) : null}
          </section>
        ) : null}

        <section className="space-y-4 rounded-2xl border bg-card p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Home className="size-4 text-primary" /> {showStore ? "Local" : "Apartamento e hóspede"}
          </div>
          {showStore ? (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Local do serviço">
              {([null, ...TEAM_ORDER] as (StaffTeam | null)[]).map((s) => (
                <button
                  key={s ?? "apartment"}
                  type="button"
                  role="radio"
                  aria-checked={store === s}
                  onClick={() => setStore(s)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    store === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:border-primary/40",
                  )}
                >
                  {s ? <Store className="size-4" /> : <Home className="size-4" />}
                  {s ? STORE_LABEL[s] : "Apartamento"}
                </button>
              ))}
            </div>
          ) : null}
          {atStore ? (
            <p className="text-sm text-muted-foreground">
              Serviço na {store ? STORE_LABEL[store] : ""} — sem apartamento nem hóspede.
            </p>
          ) : (
            <>
              <ApartmentPicker value={apartment} onChange={chooseApartment} />
              {apartment.listingId ? (
                <GuestChooser listingId={apartment.listingId} selectedId={checkinId} onSelect={chooseStay} />
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="guest_name">Hóspede</Label>
                  <Input
                    id="guest_name"
                    value={guestName}
                    maxLength={200}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      setCheckinId(null);
                      setGuestPhone(null);
                    }}
                    placeholder="Escolha acima ou digite"
                  />
                  <GuestPhone phone={guestPhone} className="text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reservation_code">Código da reserva</Label>
                  <Input
                    id="reservation_code"
                    value={reservationCode}
                    maxLength={100}
                    onChange={(e) => setReservationCode(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}
        </section>

        {showAccess ? (
          <section className="rounded-2xl border bg-card p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <DoorOpen className="size-4 text-primary" /> Acesso ao imóvel
            </div>
            <AccessChooser value={access} onChange={setAccess} at={accessAt} onAtChange={setAccessAt} />
          </section>
        ) : null}

        <div className="grid gap-4 rounded-2xl border bg-card p-5 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="title">Título</Label>
            <AiTextField
              as="input"
              field="title"
              id="title"
              name="title"
              maxLength={200}
              defaultValue={base?.title ?? ""}
              onValueChange={setTitleText}
              context={() => demandContext({ desc: descText })}
              placeholder="Ex.: Ar-condicionado do quarto não gela"
              required
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="description">Descrição</Label>
            <AiTextField
              field="description"
              id="description"
              name="description"
              rows={4}
              maxLength={4000}
              defaultValue={defaultDescription}
              onValueChange={setDescText}
              context={() => demandContext({ title: titleText })}
              placeholder="Detalhes, contato, o que já foi feito…"
            />
          </div>
          {hasPhotos(category) && !editing ? (
            <div className="space-y-1.5 md:col-span-2">
              <Label>Fotos</Label>
              {origin ? (
                <p className="text-xs text-muted-foreground">As fotos da demanda #{origin.code} vêm junto.</p>
              ) : null}
              <PhotoPicker files={photoFiles} onChange={setPhotoFiles} inWhatsApp={hasWhatsAppCopy(category)} />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label>Prioridade</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as DemandPriority)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIORITY_LABEL) as DemandPriority[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Turno</Label>
            <Select value={shift} onValueChange={(v) => setShift(v as ShiftKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">{SHIFTS.day.label} · {shiftHoursLabel("day")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {editing ? null : (
          <div className="space-y-1.5">
            <Label>Responsável</Label>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem responsável (fila)</SelectItem>
                {assignable.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.id === me?.id ? "Eu mesmo" : t.full_name || t.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          )}
        </div>

        {registerForwards.length ? (
          <section className="rounded-2xl border bg-card p-5">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
              <ArrowRightLeft className="size-4 text-primary" /> Transferir esta demanda?
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Ao registrar, você já pode repassar para outra equipe continuar.
            </p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Transferir demanda">
              {[null, ...registerForwards].map((o) => (
                <button
                  key={o ?? "none"}
                  type="button"
                  role="radio"
                  aria-checked={forwardAfter === o}
                  onClick={() => setForwardAfter(o)}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    forwardAfter === o
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:border-primary/40",
                  )}
                >
                  {o ? `Transferir para ${FORWARD_SHORT_LABEL[o]}` : "Não transferir"}
                </button>
              ))}
            </div>
            {forwardAfter ? (
              <div className="mt-4 space-y-1.5">
                <Label htmlFor="forward_note">O que já foi feito (opcional)</Label>
                <AiTextField
                  field="note"
                  id="forward_note"
                  rows={2}
                  maxLength={2000}
                  value={forwardNote}
                  onValueChange={setForwardNote}
                  context={() =>
                    `${demandContext({ title: titleText, desc: descText })}\nSerá transferida para: ${FORWARD_SHORT_LABEL[forwardAfter]}`
                  }
                  placeholder="Ex.: Hóspede relatou vazamento no banheiro"
                />
                <p className="text-xs text-muted-foreground">
                  Em seguida abre a nova demanda de {FORWARD_SHORT_LABEL[forwardAfter]} já preenchida.
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              editing || origin
                ? navigate({ to: "/operacao/demandas/$id", params: { id: (editing ?? origin)!.id } })
                : navigate({ to: "/operacao/demandas" })
            }
          >
            Cancelar
          </Button>
          <Button type="submit" variant="brand" disabled={create.isPending}>
            {create.isPending
              ? "Salvando…"
              : editing
                ? "Salvar alterações"
                : forwarding
                ? "Repassar e abrir demanda"
                : forwardAfter
                  ? `Registrar e transferir para ${FORWARD_SHORT_LABEL[forwardAfter]}`
                  : "Registrar demanda"}
          </Button>
        </div>
      </form>
    </div>
  );
}
