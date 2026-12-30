import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/**
 * Campos que só gravam quando a pessoa clica em "Salvar" (ou aperta Enter).
 * Enquanto há alteração pendente aparecem os botões Salvar / Desfazer; Esc desfaz.
 */

type Base = {
  /** Valor gravado hoje. */
  valor: string;
  /** Grava o novo valor. Pode lançar erro (mostrado em toast). Retorne false para cancelar sem mensagem. */
  onSalvar: (v: string) => unknown;
  /** Devolve uma mensagem de erro se o valor não puder ser salvo. */
  validar?: (v: string) => string | null;
  /** Mostra o toast "Salvo" ao gravar (padrão: sim). */
  avisar?: boolean;
  className?: string | undefined;
  disabled?: boolean | undefined;
};

function useRascunho({ valor, onSalvar, validar, avisar = true }: Base) {
  const [rascunho, setRascunho] = useState(valor);
  const [gravado, setGravado] = useState(valor);
  const [salvando, setSalvando] = useState(false);
  const anterior = useRef(valor);
  // Quando o valor gravado muda por fora (recarregou), acompanha se não houver edição pendente.
  useEffect(() => {
    const prev = anterior.current;
    anterior.current = valor;
    setGravado(valor);
    setRascunho((r) => (r === prev ? valor : r));
  }, [valor]);
  const alterado = rascunho !== gravado;
  async function salvar() {
    if (!alterado || salvando) return;
    const erro = validar?.(rascunho);
    if (erro) { toast.error(erro); return; }
    setSalvando(true);
    try {
      const r = await onSalvar(rascunho);
      if (r === false) return;
      setGravado(rascunho);
      if (avisar) toast.success("Salvo");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }
  return { rascunho, setRascunho, alterado, salvando, salvar, desfazer: () => setRascunho(gravado) };
}

function Botoes({ salvando, onSalvar, onDesfazer, rotulo = "Salvar" }: { salvando: boolean; onSalvar: () => void; onDesfazer: () => void; rotulo?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onSalvar}
        disabled={salvando}
        className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
        title="Salvar alteração (Enter)"
      >
        {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {rotulo}
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onDesfazer}
        disabled={salvando}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted"
        title="Desfazer (Esc)"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

type InputProps = Base & {
  type?: string | undefined;
  placeholder?: string | undefined;
  inputMode?: "decimal" | "numeric" | "text" | "email" | "tel" | "url";
  step?: string | undefined;
  min?: number | undefined;
  title?: string | undefined;
  /** Texto fixo dentro do campo, à direita (ex.: "%"). */
  sufixo?: string | undefined;
};

export function CampoSalvar(p: InputProps) {
  const r = useRascunho(p);
  return (
    <span className="inline-flex w-full items-center gap-1.5">
      <span className="relative w-full">
      <Input
        type={p.type}
        value={r.rascunho}
        placeholder={p.placeholder}
        inputMode={p.inputMode}
        step={p.step}
        min={p.min}
        title={p.title}
        disabled={p.disabled}
        onChange={(e) => r.setRascunho(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); void r.salvar(); }
          if (e.key === "Escape") r.desfazer();
        }}
        className={cn(p.className, p.sufixo && "pr-7", r.alterado && "border-primary ring-1 ring-primary/30")}
      />
      {p.sufixo && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{p.sufixo}</span>}
      </span>
      {r.alterado && <Botoes salvando={r.salvando} onSalvar={() => void r.salvar()} onDesfazer={r.desfazer} />}
    </span>
  );
}

export function TextoSalvar(p: Base & { rows?: number; placeholder?: string; rotulo?: string }) {
  const r = useRascunho(p);
  return (
    <div className="space-y-2">
      <Textarea
        rows={p.rows ?? 4}
        value={r.rascunho}
        placeholder={p.placeholder}
        disabled={p.disabled}
        onChange={(e) => r.setRascunho(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void r.salvar(); }
          if (e.key === "Escape") r.desfazer();
        }}
        className={cn(p.className, r.alterado && "border-primary ring-1 ring-primary/30")}
      />
      {r.alterado && (
        <div className="flex justify-end">
          <Botoes salvando={r.salvando} onSalvar={() => void r.salvar()} onDesfazer={r.desfazer} rotulo={p.rotulo ?? "Salvar"} />
        </div>
      )}
    </div>
  );
}

export function SelectSalvar(p: Base & { children: ReactNode; title?: string }) {
  const r = useRascunho(p);
  return (
    <span className="inline-flex items-center gap-1.5">
      <select
        value={r.rascunho}
        title={p.title}
        disabled={p.disabled}
        onChange={(e) => r.setRascunho(e.target.value)}
        className={cn(p.className, r.alterado && "border-primary ring-1 ring-primary/30")}
      >
        {p.children}
      </select>
      {r.alterado && <Botoes salvando={r.salvando} onSalvar={() => void r.salvar()} onDesfazer={r.desfazer} />}
    </span>
  );
}

/** Para componentes de valor complexo (ex.: dias da semana, blocos): guarda o rascunho e mostra Salvar. */
export function useSalvarDepois<T>(valor: T, onSalvar: (v: T) => unknown, igual: (a: T, b: T) => boolean = (a, b) => JSON.stringify(a) === JSON.stringify(b), avisar = true) {
  const [rascunho, setRascunho] = useState<T>(valor);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { setRascunho(valor); }, [JSON.stringify(valor)]); // eslint-disable-line react-hooks/exhaustive-deps
  const alterado = !igual(rascunho, valor);
  async function salvar() {
    if (!alterado) return;
    setSalvando(true);
    try { await onSalvar(rascunho); if (avisar) toast.success("Salvo"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setSalvando(false); }
  }
  const botoes = alterado ? <Botoes salvando={salvando} onSalvar={() => void salvar()} onDesfazer={() => setRascunho(valor)} /> : null;
  return { rascunho, setRascunho, alterado, botoes };
}

/** Liga/desliga que só grava ao clicar em Salvar. */
export function SwitchSalvar({ valor, onSalvar, disabled, avisar = true, rotulo, ...rest }: { valor: boolean; onSalvar: (v: boolean) => unknown; disabled?: boolean | undefined; avisar?: boolean; rotulo?: (v: boolean) => ReactNode; "aria-label"?: string }) {
  const d = useSalvarDepois(valor, onSalvar, (a, b) => a === b, avisar);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Switch checked={d.rascunho} disabled={disabled} onCheckedChange={d.setRascunho} aria-label={rest["aria-label"]} className={cn(d.alterado && "ring-2 ring-primary/40")} />
      {rotulo?.(d.rascunho)}
      {d.botoes}
    </span>
  );
}

/** Caixa de marcar que só grava ao clicar em Salvar. */
export function CheckSalvar({ valor, onSalvar, disabled, avisar = true, children, className }: { valor: boolean; onSalvar: (v: boolean) => unknown; disabled?: boolean | undefined; avisar?: boolean; children?: ReactNode; className?: string }) {
  const d = useSalvarDepois(valor, onSalvar, (a, b) => a === b, avisar);
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <label className="inline-flex items-center gap-2">
        <Checkbox checked={d.rascunho} disabled={disabled} onCheckedChange={(c) => d.setRascunho(c === true)} className={cn(d.alterado && "ring-2 ring-primary/40")} />
        {children}
      </label>
      {d.botoes}
    </span>
  );
}
