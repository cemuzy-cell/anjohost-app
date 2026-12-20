import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, HardHat } from "lucide-react";
import { providersQuery, type Provider } from "@/modules/operacao/lib/data";
import { Button } from "@/modules/operacao/components/ui/button";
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

/** Pick a provider from the registry; providers of the given specialty come first. */
export function ProviderPicker({
  selectedId,
  specialty,
  onPick,
}: {
  selectedId: string | null;
  specialty?: string | null;
  onPick: (p: Provider | null) => void;
}) {
  const { data: providers = [], isLoading } = useQuery(providersQuery);
  const [open, setOpen] = useState(false);
  const active = providers.filter((p) => p.active || p.id === selectedId);
  const match = specialty ? active.filter((p) => p.specialty === specialty) : [];
  const others = active.filter((p) => !match.includes(p));
  const selected = providers.find((p) => p.id === selectedId);

  const item = (p: Provider) => (
    <CommandItem
      key={p.id}
      value={`${p.name} ${p.company} ${p.specialty} ${p.id}`}
      onSelect={() => {
        onPick(p);
        setOpen(false);
      }}
    >
      <Check className={cn("size-4", selectedId === p.id ? "opacity-100" : "opacity-0")} />
      <span className="font-medium">{p.name}</span>
      <span className="truncate text-xs text-muted-foreground">
        {[p.specialty, p.company].filter(Boolean).join(" · ")}
      </span>
    </CommandItem>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="Escolher prestador cadastrado"
          className="h-10 w-full justify-between font-normal"
        >
          <span className={cn("flex items-center gap-2 truncate", !selected && "text-muted-foreground")}>
            <HardHat className="size-4 text-primary" />
            {selected
              ? `${selected.name}${selected.company ? ` · ${selected.company}` : ""}`
              : isLoading
                ? "Carregando prestadores…"
                : "Escolher prestador cadastrado"}
          </span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar prestador…" />
          <CommandList>
            <CommandEmpty>
              Nenhum prestador.{" "}
              <Link to="/operacao/prestadores" className="text-primary hover:underline">
                Cadastrar
              </Link>
            </CommandEmpty>
            {selected ? (
              <CommandGroup>
                <CommandItem
                  value="__none__"
                  onSelect={() => {
                    onPick(null);
                    setOpen(false);
                  }}
                >
                  <span className="text-muted-foreground">Digitar outro profissional</span>
                </CommandItem>
              </CommandGroup>
            ) : null}
            {match.length ? <CommandGroup heading={specialty ?? ""}>{match.map(item)}</CommandGroup> : null}
            {others.length ? (
              <CommandGroup heading={match.length ? "Outros prestadores" : "Prestadores"}>
                {others.map(item)}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
