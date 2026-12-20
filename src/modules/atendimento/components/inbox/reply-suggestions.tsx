import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { suggestReplies, type SuggestionSource } from "@/modules/atendimento/lib/ai-suggest.functions";
import { Button } from "@/modules/atendimento/components/ui/button";
import { cn } from "@/modules/atendimento/lib/utils";

const STATUS_STYLE: Record<SuggestionSource["status"], string> = {
  ok: "bg-success/15 text-success",
  sem_dados: "bg-secondary text-muted-foreground",
  nao_conectado: "bg-secondary text-muted-foreground",
  erro: "bg-destructive/15 text-destructive",
};

const STATUS_TEXT: Record<SuggestionSource["status"], string> = {
  ok: "",
  sem_dados: "sem dados",
  nao_conectado: "não conectado",
  erro: "erro",
};

export function SuggestButton({
  loading,
  onClick,
}: {
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      onClick={onClick}
      disabled={loading}
      aria-label="Sugerir resposta com IA"
      title="Sugerir resposta com IA (usa o texto digitado como rascunho)"
      className="text-primary"
    >
      {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
    </Button>
  );
}

export function useReplySuggestions(conversationId: string) {
  const suggest = useServerFn(suggestReplies);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    suggestions: string[];
    note: string;
    sources: SuggestionSource[];
  } | null>(null);

  const run = async (draft: string) => {
    if (loading) return;
    setLoading(true);
    try {
      const d = draft.trim();
      const res = await suggest({ data: d ? { conversationId, draft: d } : { conversationId } });
      if (!res.ok) toast.error(res.error);
      else setResult({ suggestions: res.suggestions, note: res.note, sources: res.sources });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar a sugestão");
    } finally {
      setLoading(false);
    }
  };

  return { loading, result, run, clear: () => setResult(null) };
}

export function SuggestionPanel({
  result,
  loading,
  onPick,
  onRetry,
  onClose,
  onTeach,
}: {
  result: { suggestions: string[]; note: string; sources: SuggestionSource[] };
  loading: boolean;
  onPick: (text: string) => void;
  onRetry: () => void;
  onClose: () => void;
  /** Shown to admins: opens "Ensinar a IA" for this situation. */
  onTeach?: (() => void) | undefined;
}) {
  return (
    <div className="mb-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <p className="text-sm font-semibold">Sugestões da IA</p>
        <span className="text-xs text-muted-foreground">clique para usar e editar antes de enviar</span>
        <div className="ml-auto flex items-center gap-1">
          {onTeach && (
            <Button size="sm" variant="ghost" className="h-7 text-xs text-primary" onClick={onTeach}>
              <GraduationCap /> Ensinar a IA
            </Button>
          )}
          <Button size="icon" variant="ghost" className="size-7" onClick={onRetry} disabled={loading} aria-label="Gerar outras">
            <RefreshCw className={cn(loading && "animate-spin")} />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" onClick={onClose} aria-label="Fechar sugestões">
            <X />
          </Button>
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {result.suggestions.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPick(s)}
            className="scrollbar-thin max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border bg-background p-2.5 text-left text-sm transition-colors hover:border-primary/60 hover:bg-primary/10"
          >
            {s}
          </button>
        ))}
      </div>
      {result.note && <p className="mt-2 text-xs text-ch-owner">⚠ {result.note}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">Baseado em:</span>
        {result.sources.map((s) => (
          <span
            key={s.key}
            title={s.detail}
            className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_STYLE[s.status])}
          >
            {s.label}
            {s.status === "ok" && s.detail ? ` · ${s.detail}` : ""}
            {STATUS_TEXT[s.status] ? ` · ${STATUS_TEXT[s.status]}` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
