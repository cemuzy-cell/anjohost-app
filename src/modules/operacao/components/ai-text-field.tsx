import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Sparkles, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { suggestFieldText } from "@/modules/operacao/lib/ai.functions";
import {
  AUTOCOMPLETE_DELAY_MS,
  AUTOCOMPLETE_MIN_CHARS,
  joinSuggestion,
  type AiField,
} from "@/modules/operacao/lib/ai-suggest";
import { Input } from "@/modules/operacao/components/ui/input";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import { cn } from "@/modules/operacao/lib/utils";

type Shared = {
  field: AiField;
  /** Facts the AI may use (category, apartment, guest…). Read at request time. */
  context?: string | (() => string);
  value?: string;
  onValueChange?: (v: string) => void;
  defaultValue?: string;
  /** Turn off the as-you-type suggestion (button stays). */
  autocomplete?: boolean;
  wrapperClassName?: string;
};

type Props =
  | (Shared & { as?: "textarea" } & Omit<ComponentProps<"textarea">, "value" | "defaultValue" | "onChange">)
  | (Shared & { as: "input" } & Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange">);

/**
 * Text field with AI help: a "Sugerir com IA" button that writes/improves the
 * text, and an as-you-type continuation accepted with Tab (or a tap).
 */
export function AiTextField(props: Props) {
  const {
    field,
    context,
    value: controlled,
    onValueChange,
    defaultValue,
    autocomplete = true,
    wrapperClassName,
    as,
    className,
    onKeyDown,
    onFocus,
    onBlur,
    ...rest
  } = props as Shared & { as?: "input" | "textarea"; className?: string } & Record<string, unknown> & {
      onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
      onFocus?: () => void;
      onBlur?: () => void;
    };
  const suggest = useServerFn(suggestFieldText);
  const [inner, setInner] = useState(defaultValue ?? "");
  const value = controlled ?? inner;
  const [focused, setFocused] = useState(false);
  const [ghost, setGhost] = useState("");
  const [writing, setWriting] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const reqId = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;
  const elRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const maxLength = typeof rest["maxLength"] === "number" ? (rest["maxLength"] as number) : 4000;

  function setValue(v: string) {
    const next = v.slice(0, maxLength);
    if (controlled === undefined) setInner(next);
    onValueChange?.(next);
  }

  function ctx() {
    const c = typeof context === "function" ? context() : (context ?? "");
    return c.slice(0, 4000);
  }

  // As-you-type continuation.
  useEffect(() => {
    setGhost("");
    if (!autocomplete || !focused || writing) return;
    if (value.trim().length < AUTOCOMPLETE_MIN_CHARS) return;
    const typed = value;
    const t = setTimeout(async () => {
      const el = elRef.current;
      if (el && el.selectionStart !== typed.length) return; // only when typing at the end
      const id = ++reqId.current;
      try {
        const r = await suggest({ data: { mode: "complete", field, text: typed.slice(-3000), context: ctx() } });
        if (id !== reqId.current || valueRef.current !== typed) return;
        if (r.ok && r.text.trim()) setGhost(r.text);
      } catch {
        /* silent: suggestions are optional */
      }
    }, AUTOCOMPLETE_DELAY_MS);
    return () => {
      clearTimeout(t);
      reqId.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused, autocomplete, writing, field]);

  function acceptGhost() {
    if (!ghost) return;
    setValue(joinSuggestion(value, ghost));
    setGhost("");
    elRef.current?.focus();
  }

  async function write() {
    setWriting(true);
    setGhost("");
    const before = value;
    try {
      const r = await suggest({ data: { mode: "write", field, text: before.slice(0, 4000), context: ctx() } });
      if (!r.ok) { toast.error(r.error); return; }
      if (!r.text.trim()) { toast.info("A IA não tem o que sugerir ainda. Escreva um pouco mais."); return; }
      setUndo(before);
      setValue(r.text);
    } catch {
      toast.error("A IA não respondeu. Tente de novo.");
    } finally {
      setWriting(false);
    }
  }

  function handleKey(e: KeyboardEvent<HTMLElement>) {
    if (ghost && e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      acceptGhost();
      return;
    }
    if (ghost && e.key === "Escape") setGhost("");
    onKeyDown?.(e);
  }

  const common = {
    ...rest,
    ref: elRef,
    value,
    disabled: writing || (rest["disabled"] as boolean | undefined),
    onChange: (e: { target: { value: string } }) => {
      setUndo(null);
      setValue(e.target.value);
    },
    onKeyDown: handleKey,
    onFocus: () => { setFocused(true); onFocus?.(); },
    onBlur: () => { setFocused(false); onBlur?.(); },
    className: cn(writing && "animate-pulse", className),
  };

  return (
    <div className={cn("space-y-1", wrapperClassName)}>
      {as === "input" ? (
        <Input {...(common as ComponentProps<"input">)} />
      ) : (
        <Textarea {...(common as ComponentProps<"textarea">)} />
      )}
      <div className="flex min-h-7 items-start gap-2">
        {ghost ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={acceptGhost}
            className="group flex min-w-0 flex-1 items-start gap-1.5 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-1 text-left text-xs"
            aria-label="Aceitar sugestão da IA"
          >
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 italic text-muted-foreground">
              …{ghost.trim()}
            </span>
            <kbd className="hidden shrink-0 rounded border bg-background px-1 font-mono text-[10px] text-foreground sm:inline">
              Tab
            </kbd>
            <span className="shrink-0 font-semibold text-primary sm:hidden">Aceitar</span>
          </button>
        ) : (
          <span className="flex-1" />
        )}
        {ghost ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setGhost("")}
            className="rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label="Descartar sugestão"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
        {undo !== null && !writing ? (
          <button
            type="button"
            onClick={() => { setValue(undo); setUndo(null); }}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <Undo2 className="size-3.5" /> Desfazer
          </button>
        ) : null}
        <button
          type="button"
          onClick={write}
          disabled={writing}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-60"
        >
          {writing ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
          {writing ? "Escrevendo…" : value.trim() ? "Melhorar com IA" : "Sugerir com IA"}
        </button>
      </div>
    </div>
  );
}

/** Builds a "Label: value" context block, skipping empty values. */
export function aiContext(pairs: Array<[string, string | null | undefined | false]>) {
  return pairs
    .filter(([, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => `${k}: ${(v as string).trim()}`)
    .join("\n");
}
