import { useEffect, useRef, useState } from "react";
import { formatPhone } from "@/modules/operacao/lib/phone";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, ChevronsUpDown, Home, RefreshCw, UserRound, Users } from "lucide-react";
import { listingsQuery, staysQuery, type Checkin } from "@/modules/operacao/lib/data";
import { refreshGuestyStays } from "@/modules/operacao/lib/guesty.functions";
import {
  ACCESS_HINT,
  ACCESS_LABEL,
  ACCESS_ORDER,
  isStayingNow,
  needsAccessTime,
  type DemandAccess,
} from "@/modules/operacao/lib/constants";
import { formatRio } from "@/modules/operacao/lib/checkin-rules";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/modules/operacao/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/modules/operacao/components/ui/command";
import { cn } from "@/modules/operacao/lib/utils";

export type ApartmentValue = { listingId: string | null; property: string };

/** Searchable list of Guesty apartments; a name not in Guesty can still be typed. */
export function ApartmentPicker({
  value,
  onChange,
}: {
  value: ApartmentValue;
  onChange: (v: ApartmentValue) => void;
}) {
  const qc = useQueryClient();
  const refresh = useServerFn(refreshGuestyStays);
  const { data: listings = [], isLoading } = useQuery(listingsQuery);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);
  const autoTried = useRef(false);

  async function sync(silent = false) {
    setSyncing(true);
    const r = await refresh().catch((e: Error) => ({ ok: false as const, error: e.message }));
    setSyncing(false);
    if (!r.ok) {
      if (!silent) toast.error(r.error);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["listings"] });
    await qc.invalidateQueries({ queryKey: ["stays"] });
    if (!silent) toast.success(`Guesty atualizada: ${r.listings} imóveis, ${r.stays} reservas`);
  }

  // First use: nothing imported yet, pull from Guesty once.
  useEffect(() => {
    if (!isLoading && listings.length === 0 && !autoTried.current) {
      autoTried.current = true;
      void sync(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, listings.length]);

  const typed = search.trim();
  const exact = listings.some((l) => l.name.toLowerCase() === typed.toLowerCase());

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>Apartamento</Label>
        <button
          type="button"
          onClick={() => sync()}
          disabled={syncing}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary disabled:opacity-60"
        >
          <RefreshCw className={cn("size-3", syncing && "animate-spin")} />
          {syncing ? "Atualizando…" : "Atualizar da Guesty"}
        </button>
      </div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Escolher apartamento"
            className="h-10 w-full justify-between font-normal"
          >
            <span className={cn("flex items-center gap-2 truncate", !value.property && "text-muted-foreground")}>
              <Home className="size-4 text-primary" />
              {value.property || (isLoading || syncing ? "Carregando imóveis…" : "Escolha o apartamento")}
            </span>
            <ChevronsUpDown className="size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder="Buscar apartamento…" value={search} onValueChange={setSearch} />
            <CommandList>
              <CommandEmpty>Nenhum apartamento encontrado.</CommandEmpty>
              {typed && !exact ? (
                <CommandGroup>
                  <CommandItem
                    value={`__custom__ ${typed}`}
                    onSelect={() => {
                      onChange({ listingId: null, property: typed.slice(0, 200) });
                      setOpen(false);
                    }}
                  >
                    Usar "{typed}" (fora da Guesty)
                  </CommandItem>
                </CommandGroup>
              ) : null}
              <CommandGroup heading="Guesty">
                {value.property ? (
                  <CommandItem
                    value="__none__"
                    onSelect={() => {
                      onChange({ listingId: null, property: "" });
                      setOpen(false);
                    }}
                  >
                    <span className="text-muted-foreground">Sem apartamento</span>
                  </CommandItem>
                ) : null}
                {listings.map((l) => (
                  <CommandItem
                    key={l.id}
                    value={`${l.name} ${l.title}`}
                    onSelect={() => {
                      onChange({ listingId: l.id, property: l.name });
                      setSearch("");
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("size-4", value.listingId === l.id ? "opacity-100" : "opacity-0")} />
                    <span className="font-medium">{l.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{l.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Guests of the chosen apartment: staying now first, then the next 14 days. */
export function GuestChooser({
  listingId,
  selectedId,
  onSelect,
}: {
  listingId: string;
  selectedId: string | null;
  onSelect: (stay: Checkin | null) => void;
}) {
  const { data: stays = [], isLoading } = useQuery(staysQuery(listingId));

  return (
    <div className="space-y-2">
      <Label className="block">Hóspede da reserva</Label>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Buscando reservas…</p>
      ) : stays.length === 0 ? (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          Nenhuma reserva agora nem nos próximos 14 dias neste apartamento.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {stays.map((s) => {
            const now = isStayingNow(s.checkin_at, s.checkout_at);
            const active = selectedId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelect(active ? null : s)}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors",
                  active ? "border-primary bg-primary/10" : "bg-background hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                    <UserRound className="size-4 shrink-0 text-primary" />
                    <span className="truncate">{s.guest_name}</span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      now ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {now ? "Hospedado agora" : "Próxima"}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                  <span>
                    {formatRio(s.checkin_at)} → {s.checkout_at ? formatRio(s.checkout_at) : "—"}
                  </span>
                  {s.guests_count ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" /> {s.guests_count}
                    </span>
                  ) : null}
                  {s.confirmation_code ? <span className="font-mono">{s.confirmation_code}</span> : null}
                  {s.guest_phone ? <span>{formatPhone(s.guest_phone)}</span> : null}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Maintenance / specialized-service: how the team gets into the apartment. */
export function AccessChooser({
  value,
  onChange,
  at,
  onAtChange,
}: {
  value: DemandAccess | null;
  onChange: (v: DemandAccess) => void;
  at: string;
  onAtChange: (v: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {ACCESS_ORDER.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => onChange(a)}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors",
              value === a ? "border-primary bg-primary/10" : "bg-background hover:border-primary/40",
            )}
          >
            <div className="text-sm font-semibold">{ACCESS_LABEL[a]}</div>
            <div className="text-xs text-muted-foreground">{ACCESS_HINT[a]}</div>
          </button>
        ))}
      </div>
      {needsAccessTime(value) ? (
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="access_at">Data e hora marcadas</Label>
          <Input
            id="access_at"
            type="datetime-local"
            value={at}
            onChange={(e) => onAtChange(e.target.value)}
          />
        </div>
      ) : null}
    </div>
  );
}
