import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  Hand,
  Link2,
  RotateCcw,
  Send,
  UserMinus,
  UserRoundCog,
  CircleCheckBig,
  ClipboardPlus,
  DoorOpen,
  FileCheck2,
  FileBarChart,
  Loader2,
  UserPlus,
  ImagePlus,
  X,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  channelInfo,
  canStartWhatsAppConversation,
  isWhatsAppWindowOpen,
  replyBlockReason,
  whatsappWindowApplies,
  type Channel,
} from "@/modules/atendimento/lib/channels";
import {
  actions,
  conversationQuery,
  hubLinksQuery,
  initials,
  meQuery,
  messagesQuery,
  profilesQuery,
  type ConversationEvent,
  type Message,
} from "@/modules/atendimento/lib/inbox-data";
import { sendReply } from "@/modules/atendimento/lib/inbox.functions";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Textarea } from "@/modules/atendimento/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/modules/atendimento/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/modules/atendimento/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/modules/atendimento/components/ui/tooltip";
import { ChannelDot } from "./channel-dot";
import { SuggestButton, SuggestionPanel, useReplySuggestions } from "./reply-suggestions";
import { EMPTY_TRAINING, TrainingDialog } from "./training-dialog";
import type { TrainingInput } from "@/modules/atendimento/lib/ai-training-data";
import {
  canRegisterCheckin,
  checkinFormFrom,
  checkinLink,
  checkinViaApi,
  demandFormFrom,
  type CheckinForm,
  type DemandForm,
} from "@/modules/atendimento/lib/operacao-links";
import { CheckinDialog, DemandDialog } from "./operacao-dialogs";
import { OwnerReportDialog } from "./owner-report-dialog";
import { MessageMedia, hasViewableMedia } from "./message-media";
import { mediaCaption } from "@/modules/atendimento/lib/zapi-parse";
import { HubLinkDialog } from "./hub-link-dialog";
import { CrmLeadDialog } from "./crm-lead-dialog";
import { canOwnerReport } from "@/modules/atendimento/lib/owner-report-rules";
import { canSendToCrm, crmLeadFormFrom, type CrmLeadForm } from "@/modules/atendimento/lib/crm-links";
import { markOperacaoDocsReceived } from "@/modules/atendimento/lib/operacao.functions";
import { cn } from "@/modules/atendimento/lib/utils";
import { IMAGE_ACCEPT, imageFileError } from "@/modules/atendimento/lib/outbound-image";

const VIA_LABEL: Record<string, string> = {
  app: "pelo Atendimento",
  pms: "pelo PMS",
  celular: "pelo celular",
  automatico: "mensagem automática",
};

const EVENT_LABEL: Record<string, string> = {
  assumiu: "assumiu a conversa",
  transferiu: "transferiu para",
  liberou: "liberou a conversa",
  resolveu: "marcou como resolvida",
  reabriu: "reabriu a conversa",
  reabriu_automaticamente: "reabriu a conversa ao receber uma nova mensagem",
};

type Item =
  | { kind: "msg"; at: string; msg: Message }
  | { kind: "event"; at: string; ev: ConversationEvent };

function StatusIcon({ status, error }: { status: string | null; error: string | null }) {
  if (!status) return null;
  if (status === "failed")
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <AlertTriangle className="size-3.5 text-destructive" />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{error || "Falha no envio"}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  if (status === "accepted") return <Clock className="size-3.5 opacity-70" />;
  if (status === "sent") return <Check className="size-3.5 opacity-70" />;
  if (status === "delivered") return <CheckCheck className="size-3.5 opacity-70" />;
  if (status === "read") return <CheckCheck className="size-3.5 text-ch-booking" />;
  return null;
}

export function ChatThread({ channel, conversationId }: { channel: Channel; conversationId: string }) {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: profiles } = useQuery(profilesQuery);
  const { data: conv, isError: conversationError, refetch: retryConversation } = useQuery(conversationQuery(conversationId));
  const { data: thread, isError: threadError, isLoading: threadLoading, refetch: retryThread } = useQuery(messagesQuery(conversationId));
  const send = useServerFn(sendReply);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [image, setImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const selectionRef = useRef(0);
  const chooseImage = async (file?: File) => {
    if (!file) return;
    const error = imageFileError(file.type, file.size);
    if (error) { toast.error(error); return; }
    const selection = ++selectionRef.current;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Imagem inválida"));
        reader.onerror = () => reject(new Error("Não foi possível abrir a imagem"));
        reader.readAsDataURL(file);
      });
      if (selection === selectionRef.current) setImage({ dataUrl, name: file.name.slice(0, 255) });
    } catch { toast.error("Não foi possível abrir a imagem."); }
  };
  const [confirmTake, setConfirmTake] = useState(false);
  const ai = useReplySuggestions(conversationId);
  const [teach, setTeach] = useState<TrainingInput | null>(null);
  const [demand, setDemand] = useState<DemandForm | null>(null);
  const [checkin, setCheckin] = useState<CheckinForm | null>(null);
  const openDemand = () => {
    if (!conv) return;
    const incoming = (thread?.messages ?? [])
      .filter((m) => m.direction === "in" && m.body?.trim())
      .slice(-3)
      .map((m) => m.body as string);
    setDemand(demandFormFrom(conv, incoming));
  };
  const markDocs = useServerFn(markOperacaoDocsReceived);
  const [docsSaving, setDocsSaving] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [crmLead, setCrmLead] = useState<CrmLeadForm | null>(null);
  const openCrmLead = () => {
    if (!conv) return;
    const incoming = (thread?.messages ?? [])
      .filter((m) => m.direction === "in" && m.body?.trim())
      .slice(-3)
      .map((m) => m.body as string);
    setCrmLead(crmLeadFormFrom(conv, incoming));
  };
  const { data: hubLinks } = useQuery({ ...hubLinksQuery(conversationId), enabled: canOwnerReport(channel) });
  const docsReceived = async () => {
    setDocsSaving(true);
    try {
      const r = await markDocs({ data: { conversationId } });
      if (r.ok)
        toast.success(r.message, {
          action: { label: "Abrir", onClick: () => window.open(r.url, "_blank", "noopener,noreferrer") },
        });
      else toast.error(r.error);
    } catch {
      toast.error("Não foi possível registrar os documentos. Tente de novo.");
    } finally {
      setDocsSaving(false);
    }
  };
  const openCheckin = () => {
    if (conv) setCheckin(checkinFormFrom(conv));
  };
  const openTeach = () => {
    const lastIn = [...(thread?.messages ?? [])].reverse().find((m) => m.direction === "in");
    setTeach({
      ...EMPTY_TRAINING,
      situation: lastIn?.body ? `Quando ${channel === "whatsapp_proprietario" ? "o proprietário" : "o hóspede"} disser algo como: "${lastIn.body.trim().slice(0, 300)}"` : "",
      example_reply: text.trim(),
      audience: channel === "whatsapp_proprietario" ? "proprietario" : "hospede",
    });
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const names = useMemo(
    () => new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || "Atendente"])),
    [profiles],
  );

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      ...(thread?.messages ?? []).map((m) => ({ kind: "msg" as const, at: m.created_at, msg: m })),
      ...(thread?.events ?? []).map((e) => ({ kind: "event" as const, at: e.created_at, ev: e })),
    ];
    return out.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }, [thread]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [items.length, conversationId]);

  useEffect(() => {
    if (me && me.level !== "demo" && conv && conv.unread_count > 0) {
      actions.markRead(conv.id).catch(() => undefined);
    }
  }, [conv, me]);

  useEffect(() => {
    inputRef.current?.focus();
    selectionRef.current += 1;
    setImage(null);
    setText("");
  }, [conversationId]);

  if (conversationError) {
    return <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground"><p>Não foi possível abrir esta conversa.</p><Button variant="outline" onClick={() => void retryConversation()}>Tentar novamente</Button></div>;
  }
  if (!conv || !me) {
    return <div className="flex flex-1 items-center justify-center text-muted-foreground">Carregando…</div>;
  }

  const info = channelInfo(channel);
  const assigneeName = conv.assigned_to ? names.get(conv.assigned_to) : null;
  const mine = conv.assigned_to === me.id;
  const readOnly = me.level === "demo";
  const blocked = replyBlockReason(conv.assigned_to, me.id, assigneeName);
  const waClosed = whatsappWindowApplies(channel) && !isWhatsAppWindowOpen(conv.last_inbound_at);

  const run = async (fn: () => Promise<void>, ok?: string) => {
    if (readOnly) return;
    try {
      await fn();
      if (ok) toast.success(ok);
      qc.invalidateQueries({ queryKey: ["conversation", conv.id] });
      qc.invalidateQueries({ queryKey: ["messages", conv.id] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    }
  };

  const submit = async () => {
    const body = text.trim();
    if (readOnly || (!body && !image) || sending || blocked || waClosed) return;
    setSending(true);
    try {
      const res = await send({ data: { conversationId: conv.id, body, ...(image ? { image } : {}) } });
      if (!res.ok) toast.error(res.error);
      else { setText(""); setImage(null); }
      qc.invalidateQueries({ queryKey: ["messages", conv.id] });
      qc.invalidateQueries({ queryKey: ["conversation", conv.id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao enviar");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const others = (profiles ?? []).filter((p) => p.approved && p.id !== conv.assigned_to);

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-thread">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3 border-b bg-panel px-4 py-3">
        <Link
          to="/atendimento/inbox/$channel"
          params={{ channel }}
          className="text-muted-foreground md:hidden"
          aria-label="Voltar"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
          {initials(conv.contact_name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-semibold">{conv.contact_name || conv.contact_phone}</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
              <ChannelDot channel={channel} /> {info.label}
            </span>
            {conv.is_group && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                Grupo
              </span>
            )}
            {conv.status === "resolvida" && (
              <span className="rounded-full bg-success/20 px-2 py-0.5 text-[10px] font-medium text-success">
                Resolvida
              </span>
            )}
            {conv.status === "aberta" && conv.reopened_at && (
              <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
                Reaberta
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {[
              conv.listing_name,
              conv.reservation_code && `Reserva ${conv.reservation_code}`,
              conv.check_in &&
                conv.check_out &&
                `${format(new Date(conv.check_in), "dd/MM", { locale: ptBR })} → ${format(new Date(conv.check_out), "dd/MM", { locale: ptBR })}`,
              info.source === "whatsapp" && conv.contact_phone && `+${conv.contact_phone}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          {!readOnly && canOwnerReport(channel) && (
            <Button variant="outline" onClick={() => setLinkOpen(true)} title="Vincular a proprietário ou apartamentos do Investor Hub">
              <Link2 />
              <span className="hidden lg:inline">Vincular</span>
            </Button>
          )}
          {canOwnerReport(channel) && (
            <Button variant="outline" onClick={() => setReportOpen(true)} title="Relatório de reservas do mês">
              <FileBarChart />
              <span className="hidden lg:inline">Relatório do mês</span>
            </Button>
          )}
          {!readOnly && canSendToCrm(conv) && (
            <Button variant="outline" onClick={openCrmLead} title="Criar lead no Anjo Host CRM">
              <UserPlus />
              <span className="hidden lg:inline">Lead CRM</span>
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" title="Ações no Operação Dia e Noite" disabled={docsSaving || readOnly}>
                {docsSaving ? <Loader2 className="animate-spin" /> : <ClipboardPlus />}
                <span className="hidden lg:inline">Operação</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Operação Dia e Noite</DropdownMenuLabel>
              <DropdownMenuItem onClick={openDemand}>
                <ClipboardPlus /> Gerar demanda
              </DropdownMenuItem>
              {canRegisterCheckin(channel) &&
                (checkinViaApi(channel) ? (
                  <DropdownMenuItem onClick={openCheckin}>
                    <DoorOpen /> Registrar check-in
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem asChild>
                    <a href={checkinLink()} target="_blank" rel="noopener noreferrer">
                      <DoorOpen /> Registrar check-in
                    </a>
                  </DropdownMenuItem>
                ))}
              {canRegisterCheckin(channel) && (
                <DropdownMenuItem onClick={() => void docsReceived()}>
                  <FileCheck2 /> Documentos recebidos
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {!readOnly && !conv.assigned_to && (
            <Button onClick={() => run(() => actions.claim(conv.id), "Conversa assumida")} className="shadow-glow">
              <Hand /> Assumir conversa
            </Button>
          )}
          {!readOnly && conv.assigned_to && !mine && (
            <>
              <span className="hidden rounded-full bg-secondary px-3 py-1 text-xs sm:inline">
                Com <strong>{assigneeName}</strong>
              </span>
              <Button variant="outline" onClick={() => setConfirmTake(true)}>
                <Hand /> Assumir para mim
              </Button>
            </>
          )}
          {mine && (
            <span className="hidden rounded-full bg-primary/20 px-3 py-1 text-xs font-medium text-primary sm:inline">
              Com você
            </span>
          )}
          {!readOnly && (mine || me.isAdmin) && conv.assigned_to && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Transferir">
                  <UserRoundCog />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Transferir para</DropdownMenuLabel>
                {others.length === 0 && (
                  <DropdownMenuItem disabled>Nenhum outro atendente</DropdownMenuItem>
                )}
                {others.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onClick={() =>
                      run(() => actions.transfer(conv.id, p.id), `Transferida para ${p.full_name}`)
                    }
                  >
                    {p.full_name || p.email}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem
                  onClick={() => run(() => actions.release(conv.id), "Conversa liberada")}
                  className="text-muted-foreground"
                >
                  <UserMinus /> Liberar (sem atendente)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!readOnly && (conv.status === "aberta" ? (
            <Button
              variant="secondary"
              onClick={() => run(() => actions.setStatus(conv.id, "resolvida"), "Marcada como resolvida")}
            >
              <CircleCheckBig /> <span className="hidden lg:inline">Resolver</span>
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => run(() => actions.setStatus(conv.id, "aberta"))}>
              <RotateCcw /> <span className="hidden lg:inline">Reabrir</span>
            </Button>
          ))}
        </div>
      </header>
      {canOwnerReport(channel) && hubLinks && (
        <div className="flex flex-wrap items-center gap-1.5 border-b bg-panel px-4 py-2 text-xs">
          <Link2 className="size-3.5 text-muted-foreground" />
          {hubLinks.length === 0 ? (
            <>
              <span className="text-muted-foreground">Ainda não vinculada a um proprietário do Investor Hub.</span>
              <Button variant="link" disabled={readOnly} className="h-auto p-0 text-xs" onClick={() => setLinkOpen(true)}>
                Vincular agora
              </Button>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">Vinculada a:</span>
              {hubLinks.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setLinkOpen(true)}
                  className="rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground hover:bg-secondary/70"
                  title={l.kind === "owner" ? "Proprietário — todos os apartamentos dele" : "Apartamento"}
                >
                  {l.kind === "owner" ? "👤 " : "🏠 "}
                  {l.label || "sem nome"}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-3 overflow-y-auto px-4 py-6 md:px-8">
        {threadLoading && <p className="text-center text-sm text-muted-foreground">Carregando mensagens…</p>}
        {threadError && <div className="text-center text-sm text-destructive"><p>Não foi possível carregar as mensagens.</p><Button variant="link" onClick={() => void retryThread()}>Tentar novamente</Button></div>}
        {!threadLoading && !threadError && items.length === 0 && (
          <p className="pt-10 text-center text-sm text-muted-foreground">Nenhuma mensagem ainda.</p>
        )}
        {items.map((it) => {
          if (it.kind === "event") {
            const actor = it.ev.actor_id ? names.get(it.ev.actor_id) : it.ev.kind === "reabriu_automaticamente" ? "Sistema" : "Alguém";
            const target = it.ev.target_id ? names.get(it.ev.target_id) : null;
            let label = `${actor} ${EVENT_LABEL[it.ev.kind] ?? it.ev.kind}`;
            if (it.ev.kind === "transferiu" && target) label += ` ${target}`;
            if (it.ev.kind === "assumiu" && target) label += ` (estava com ${target})`;
            return (
              <div key={`e-${it.ev.id}`} className="flex justify-center">
                <span className="rounded-full bg-secondary/70 px-3 py-1 text-[11px] text-muted-foreground">
                  {label} · {format(new Date(it.at), "dd/MM HH:mm")}
                </span>
              </div>
            );
          }
          const m = it.msg;
          if (m.direction === "note") {
            return (
              <div key={m.id} className="mx-auto max-w-lg rounded-lg bg-bubble-note px-3 py-2 text-xs">
                <p className="mb-1 font-semibold text-ch-owner">Nota interna · {m.sender_name}</p>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </div>
            );
          }
          const inbound = m.direction === "in";
          const byMe = m.sent_by === me.id;
          const who = inbound
            ? m.sender_name || conv.contact_name
            : byMe
              ? "Você"
              : (m.sent_by ? names.get(m.sent_by) : null) || m.sender_name || "Equipe";
          return (
            <div key={m.id} className={cn("flex", inbound ? "justify-start" : "justify-end")}>
              <div className="max-w-[78%] md:max-w-[65%]">
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-sm shadow-sm",
                    inbound && "rounded-bl-md border border-border bg-bubble-in text-bubble-in-foreground",
                    !inbound && byMe && "rounded-br-md bg-bubble-mine text-bubble-mine-foreground",
                    !inbound && !byMe && "rounded-br-md bg-bubble-team text-bubble-team-foreground",
                    m.status === "failed" && "opacity-70 ring-1 ring-destructive",
                  )}
                >
                  {hasViewableMedia(m) ? (
                    <div className="space-y-1.5">
                      <MessageMedia type={m.media_type ?? "image"} mediaId={m.media_id ?? ""} name={m.media_name} />
                      {mediaCaption(m.body, m.media_name) && (
                        <p className="whitespace-pre-wrap break-words">{mediaCaption(m.body, m.media_name)}</p>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{m.body || "—"}</p>
                  )}
                </div>
                <div
                  className={cn(
                    "mt-1 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground",
                    !inbound && "justify-end",
                  )}
                >
                  {!inbound && (
                    <span className="font-medium text-foreground/80">
                      {who}
                      <span className="font-normal text-muted-foreground"> {VIA_LABEL[m.sent_via] ?? ""}</span>
                    </span>
                  )}
                  {inbound && <span>{who}</span>}
                  <span>· {format(new Date(m.created_at), "dd/MM HH:mm")}</span>
                  {!inbound && <StatusIcon status={m.status} error={m.error} />}
                </div>
                {m.status === "failed" && m.error && (
                  <p className="px-1 text-right text-[11px] text-destructive">{m.error}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <footer className="border-t bg-panel px-4 py-3">
        {readOnly ? <p className="py-2 text-sm text-muted-foreground">Acesso Demo · Somente visualização</p> : blocked ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-3 text-sm">
            <span className="text-muted-foreground">{blocked}</span>
            <Button size="sm" variant="outline" onClick={() => setConfirmTake(true)}>
              Assumir
            </Button>
          </div>
        ) : (
          <>
            {waClosed && (
              <p className="mb-2 flex items-center gap-1.5 text-xs text-ch-owner">
                <AlertTriangle className="size-3.5" />
                Mais de 24h sem mensagem do contato: o WhatsApp só aceita resposta com modelo aprovado.
              </p>
            )}
            {!conv.assigned_to && (
              <p className="mb-2 text-xs text-muted-foreground">
                Ao enviar, a conversa passa a ser sua automaticamente.
              </p>
            )}
            {ai.result && (
              <SuggestionPanel
                result={ai.result}
                loading={ai.loading}
                onRetry={() => void ai.run(text)}
                onClose={ai.clear}
                onTeach={me?.isAdmin ? openTeach : undefined}
                onPick={(s) => {
                  setText(s);
                  ai.clear();
                  inputRef.current?.focus();
                }}
              />
            )}
            {image && (
              <div className="mb-2 flex items-center gap-3 border-b pb-2">
                <img src={image.dataUrl} alt="Imagem anexada" className="size-20 rounded-md object-contain" />
                <span className="min-w-0 flex-1 truncate text-sm">{image.name}</span>
                <Button size="icon" variant="ghost" aria-label="Remover imagem" disabled={sending} onClick={() => setImage(null)}><X /></Button>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border bg-background p-2 focus-within:border-primary/60">
              {canStartWhatsAppConversation(channel) && (
                <>
                  <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} aria-label="Escolher imagem" className="hidden" onChange={(e) => { void chooseImage(e.target.files?.[0]); e.target.value = ""; }} />
                  <TooltipProvider><Tooltip><TooltipTrigger asChild>
                    <Button size="icon" variant="ghost" aria-label="Anexar imagem" disabled={sending || waClosed} onClick={() => fileRef.current?.click()}><ImagePlus /></Button>
                  </TooltipTrigger><TooltipContent>Anexar imagem</TooltipContent></Tooltip></TooltipProvider>
                </>
              )}
              <SuggestButton loading={ai.loading} onClick={() => void ai.run(text)} />
              <Textarea
                ref={inputRef}
                value={text}
                disabled={sending}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submit();
                  }
                }}
                rows={1}
                placeholder={image ? "Legenda (opcional)…" : `Responder pelo ${info.label}…`}
                className="max-h-40 min-h-10 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
              />
              <Button size="icon" onClick={submit} disabled={(!text.trim() && !image) || sending || waClosed} aria-label="Enviar">
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </div>
          </>
        )}
      </footer>

      {demand && (
        <DemandDialog
          open
          onOpenChange={(o) => !o && setDemand(null)}
          conversationId={conversationId}
          initial={demand}
        />
      )}
      {checkin && (
        <CheckinDialog
          open
          onOpenChange={(o) => !o && setCheckin(null)}
          conversationId={conversationId}
          initial={checkin}
        />
      )}
      {canOwnerReport(channel) && (
        <OwnerReportDialog open={reportOpen} onOpenChange={setReportOpen} conversationId={conversationId} />
      )}
      {canOwnerReport(channel) && (
        <HubLinkDialog open={linkOpen} onOpenChange={setLinkOpen} conversationId={conversationId} />
      )}
      {crmLead && (
        <CrmLeadDialog
          open
          onOpenChange={(o) => !o && setCrmLead(null)}
          conversationId={conversationId}
          initial={crmLead}
        />
      )}

      <TrainingDialog
        open={Boolean(teach)}
        onOpenChange={(o) => !o && setTeach(null)}
        id={null}
        initial={teach ?? EMPTY_TRAINING}
      />

      <AlertDialog open={confirmTake} onOpenChange={setConfirmTake}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Assumir esta conversa?</AlertDialogTitle>
            <AlertDialogDescription>
              Ela está com {assigneeName ?? "outro atendente"}. A troca fica registrada no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => actions.claim(conv.id), "Conversa assumida")}>
              Assumir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
