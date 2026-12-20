import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { guestyApply, guestyDoubleCheck, guestyListings, guestySyncNow, guestySyncStatus, saveGuestyLinks } from "@/modules/proprietario/lib/guesty.functions";
import { applyBlock, guestyGross, splitIds, type CheckKind, type CheckRow, type GuestySyncInfo } from "@/modules/proprietario/lib/guesty-check";
import { brl } from "@/modules/proprietario/lib/finance";

type Result = Awaited<ReturnType<typeof guestyDoubleCheck>>;
const KIND: Record<CheckKind, { label: string; action?: string; cls: string }> = {
  ok: { label: "Conferida", cls: "bg-muted text-muted-foreground" },
  value: { label: "Valor diferente", action: "Usar valor Guesty", cls: "bg-accent text-accent-foreground" },
  dates: { label: "Datas diferentes", action: "Usar datas Guesty", cls: "bg-accent text-accent-foreground" },
  missing: { label: "Falta no hub", action: "Importar", cls: "bg-primary text-primary-foreground" },
  canceled: { label: "Cancelada na Guesty", action: "Cancelar no hub", cls: "bg-destructive text-destructive-foreground" },
  only_hub: { label: "Só no hub", cls: "bg-secondary text-secondary-foreground" },
};
const ACTION: Partial<Record<CheckKind, "import" | "fix_value" | "fix_dates" | "cancel">> = { missing: "import", value: "fix_value", dates: "fix_dates", canceled: "cancel" };
const fmt = (d: string) => d.split("-").reverse().join("/");
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function GuestyCheck() {
  const qc = useQueryClient();
  const check = useServerFn(guestyDoubleCheck);
  const apply = useServerFn(guestyApply);
  const today = new Date();
  const [from, setFrom] = useState(iso(new Date(today.getFullYear() - 1, today.getMonth(), 1)));
  const [to, setTo] = useState(iso(new Date(today.getFullYear() + 1, today.getMonth() + 1, 0)));
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState<"past" | "future">("past");
  const [kind, setKind] = useState<CheckKind | "issues" | "all">("issues");
  const [prop, setProp] = useState("");
  const [done, setDone] = useState<Set<string>>(new Set());

  async function run() {
    setBusy(true);
    try { setRes(await check({ data: { from, to } })); setDone(new Set()); }
    catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  const propName = (id: string) => res?.props.find((p) => p.id === id)?.name ?? "—";
  const key = (r: CheckRow) => r.guesty?.id ?? r.hub?.id ?? "";
  const rows = useMemo(() => (res?.rows ?? [])
    .filter((r) => r.period === period && (!prop || r.property_id === prop))
    .filter((r) => kind === "all" ? true : kind === "issues" ? r.kind !== "ok" && r.kind !== "only_hub" : r.kind === kind)
    .sort((a, b) => (a.guesty?.checkIn ?? a.hub?.check_in ?? "").localeCompare(b.guesty?.checkIn ?? b.hub?.check_in ?? "") * (period === "past" ? -1 : 1)),
  [res, period, kind, prop]);
  const counts = useMemo(() => {
    const c = { past: {} as Record<string, number>, future: {} as Record<string, number> };
    for (const r of res?.rows ?? []) if (!prop || r.property_id === prop) c[r.period][r.kind] = (c[r.period][r.kind] ?? 0) + 1;
    return c;
  }, [res, prop]);

  async function applyRows(list: CheckRow[]) {
    const items = list.filter((r) => ACTION[r.kind] && r.guesty && !applyBlock(r) && !done.has(key(r))).map((r) => ({
      action: ACTION[r.kind]!, property_id: r.property_id, hub_id: r.hub?.id ?? null, guesty_id: r.guesty!.id, code: r.guesty!.code,
      guest: r.guesty!.guest, channel: r.guesty!.channel, check_in: r.guesty!.checkIn, check_out: r.guesty!.checkOut,
      total: guestyGross(r.guesty!), cleaning: r.guesty!.cleaning, channel_fee: r.guesty!.channelFee, base: r.guesty!.base,
    }));
    if (!items.length) return void toast.info("Nada para aplicar");
    if (items.length > 1 && !confirm(`Aplicar ${items.length} correções vindas da Guesty?`)) return;
    setBusy(true);
    try {
      let ok = 0; const errs: string[] = [];
      for (let i = 0; i < items.length; i += 200) {
        const r = await apply({ data: { items: items.slice(i, i + 200) } });
        ok += r.done; errs.push(...r.errors);
      }
      setDone((s) => new Set([...s, ...items.map((i) => i.guesty_id)]));
      toast.success(`${ok} reservas ajustadas`);
      if (errs.length) toast.error(`${errs.length} não aplicadas: ${errs.slice(0, 3).join(" · ")}`);
      qc.invalidateQueries();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <GuestyAutoSync />
      <div className="rounded-xl border bg-card p-4">
        <h2 className="text-lg font-semibold">Conferência de reservas com a Guesty</h2>
        <p className="text-sm text-muted-foreground">Compara cada reserva da Guesty com o hub usando a regra de cada apartamento: repasse do canal (já sem a taxa do canal e sem impostos) − taxa de limpeza (mantida quando o apartamento não retém a limpeza), comissão do contrato e competência por canal. Reservas diretas e do site pagam 10% de taxa de canal Anjo Host. As diferenças que a sincronização automática não resolve sozinha só mudam quando você aplica.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1"><Label>De</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="space-y-1"><Label>Até</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <Button onClick={run} disabled={busy}>{busy ? "Conferindo…" : "Conferir com a Guesty"}</Button>
          {res && <p className="text-xs text-muted-foreground">{res.guestyTotal} reservas lidas na Guesty · hoje {fmt(res.today)}</p>}
        </div>
      </div>

      <GuestyLinks />

      {res && (
        <>
          <div className="flex flex-wrap gap-2">
            {(["past", "future"] as const).map((p) => (
              <Button key={p} variant={period === p ? "default" : "outline"} onClick={() => setPeriod(p)}>
                {p === "past" ? "Passado" : "Futuro e em andamento"} ({Object.values(counts[p]).reduce((a, b) => a + b, 0)})
              </Button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(KIND) as CheckKind[]).map((k) => (
              <button key={k} onClick={() => setKind(k)} className={`rounded-lg border p-3 text-left ${kind === k ? "ring-2 ring-primary" : ""}`}>
                <p className="text-xs text-muted-foreground">{KIND[k].label}</p>
                <p className="text-2xl font-bold">{counts[period][k] ?? 0}</p>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
            <div className="space-y-1"><Label>Apartamento</Label>
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={prop} onChange={(e) => setProp(e.target.value)}>
                <option value="">Todos vinculados</option>
                {res.props.filter((p) => p.linked).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Mostrar</Label>
              <select className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="issues">Só divergências</option>
                <option value="all">Tudo</option>
                {(Object.keys(KIND) as CheckKind[]).map((k) => <option key={k} value={k}>{KIND[k].label}</option>)}
              </select>
            </div>
            <Button variant="secondary" disabled={busy} onClick={() => applyRows(rows)}>Aplicar todas as sugestões da lista</Button>
            <p className="ml-auto text-xs text-muted-foreground">{rows.length} reservas</p>
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                <tr><th className="p-3">Situação</th><th>Apartamento</th><th>Hóspede · canal</th><th>Datas Guesty</th><th>Datas hub</th><th>Competência</th><th>Base Guesty</th><th>Valor no hub</th><th>Diferença</th><th>Comissão</th><th /></tr>
              </thead>
              <tbody>
                {rows.slice(0, 800).map((r) => {
                  const k = KIND[r.kind]; const applied = done.has(key(r));
                  return (
                    <tr key={key(r) + r.kind} className="border-t align-top">
                      <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs ${k.cls}`}>{k.label}</span></td>
                      <td>{propName(r.property_id)}</td>
                      <td>{r.guesty?.guest ?? r.hub?.guest_name ?? "—"}<div className="text-xs text-muted-foreground">{r.guesty?.channel ?? r.hub?.channel ?? ""}{r.guesty?.code ? ` · ${r.guesty.code}` : ""}{r.hub?.stays_id ? " · Stays" : ""}</div></td>
                      <td>{r.guesty ? `${fmt(r.guesty.checkIn)} → ${fmt(r.guesty.checkOut)}` : "—"}</td>
                      <td>{r.hub ? `${fmt(r.hub.check_in)} → ${fmt(r.hub.check_out)}` : "—"}</td>
                      <td>{r.competence.split("-").reverse().join("/")}</td>
                      <td>{r.guesty ? brl(r.guesty.base) : "—"}</td>
                      <td>{r.hub ? brl(r.hub.value) : "—"}{r.hub?.override_value != null && <div className="text-xs text-muted-foreground">corrigido</div>}</td>
                      <td className={Math.abs(r.diff) > 1 ? "font-semibold" : ""}>{r.hub && r.guesty ? brl(r.diff) : "—"}</td>
                      <td>{brl(r.commission)}</td>
                      <td className="p-2">{k.action && r.guesty && (applyBlock(r) ? <span className="text-xs text-muted-foreground">{applyBlock(r)}</span> : applied ? <span className="text-xs text-muted-foreground">Aplicado</span> : <Button size="sm" variant="outline" disabled={busy} onClick={() => applyRows([r])}>{k.action}</Button>)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && <p className="p-4 text-muted-foreground">Nenhuma reserva nesta seleção.</p>}
            {rows.length > 800 && <p className="p-4 text-xs text-muted-foreground">Mostrando 800 — filtre por apartamento para ver o restante.</p>}
          </div>
          {res.unlinked.length > 0 && (
            <div className="rounded-xl border bg-card p-4 text-sm">
              <p className="font-medium">Anúncios da Guesty sem apartamento vinculado ({res.unlinked.length})</p>
              <p className="text-xs text-muted-foreground">Essas reservas não foram conferidas. Vincule-os acima para incluir.</p>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{res.unlinked.map((u) => <li key={u.id}>{u.name} <span className="text-muted-foreground">· {u.count} reservas</span></li>)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function GuestyLinks() {
  const load = useServerFn(guestyListings);
  const save = useServerFn(saveGuestyLinks);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listings, setListings] = useState<{ id: string; name: string }[]>([]);
  const [props, setProps] = useState<{ id: string; name: string; guesty_listing_id: string | null }[]>([]);
  const [sel, setSel] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");

  async function start() {
    setBusy(true);
    try {
      const { supabase } = await import("@/modules/proprietario/integrations/supabase/client");
      const [r, p] = await Promise.all([load(), supabase.from("properties").select("id, name, guesty_listing_id").order("name")]);
      setListings(r.listings);
      const ps = p.data ?? [];
      setProps(ps);
      setSel(Object.fromEntries(ps.map((x) => [x.id, x.guesty_listing_id ?? r.suggestions[x.id] ?? ""])));
      setOpen(true);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  async function persist() {
    const links = props.filter((p) => (p.guesty_listing_id ?? "") !== (sel[p.id] ?? "")).map((p) => ({ property_id: p.id, guesty_listing_id: sel[p.id] || null }));
    if (!links.length) return void toast.info("Nenhuma alteração");
    setBusy(true);
    try { const r = await save({ data: { links } }); toast.success(`${r.saved} vínculos salvos`); setProps(props.map((p) => ({ ...p, guesty_listing_id: sel[p.id] || null }))); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  const shown = props.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="font-medium">Vínculo dos apartamentos com a Guesty</p>
          <p className="text-xs text-muted-foreground">Sem vínculo salvo, a conferência casa pelo nome e número do anúncio (inclui anúncios recriados). Um apartamento pode ter mais de um anúncio.</p>
        </div>
        <Button variant="outline" className="ml-auto" disabled={busy} onClick={open ? () => setOpen(false) : start}>{open ? "Fechar" : busy ? "Carregando…" : "Revisar vínculos"}</Button>
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="flex gap-3"><Input placeholder="Buscar apartamento…" value={q} onChange={(e) => setQ(e.target.value)} /><Button disabled={busy} onClick={persist}>Salvar vínculos</Button></div>
          <div className="max-h-96 overflow-y-auto rounded border">
            <table className="w-full text-sm">
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="p-2">{p.name}{!p.guesty_listing_id && !!sel[p.id] && <span className="ml-2 text-xs text-muted-foreground">(sugestão)</span>}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {splitIds(sel[p.id]).map((id) => (
                          <span key={id} className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                            {listings.find((l) => l.id === id)?.name ?? id}
                            <button type="button" aria-label="Remover vínculo" onClick={() => setSel({ ...sel, [p.id]: splitIds(sel[p.id]).filter((x) => x !== id).join(",") })}>×</button>
                          </span>
                        ))}
                        <select className="h-8 rounded-md border bg-background px-2 text-xs" value="" onChange={(e) => e.target.value && setSel({ ...sel, [p.id]: [...splitIds(sel[p.id]), e.target.value].join(",") })}>
                          <option value="">+ anúncio</option>
                          {listings.filter((l) => !splitIds(sel[p.id]).includes(l.id)).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function GuestyAutoSync() {
  const qc = useQueryClient();
  const status = useServerFn(guestySyncStatus);
  const syncNow = useServerFn(guestySyncNow);
  const [busy, setBusy] = useState(false);
  const st = useQuery({ queryKey: ["guesty-sync-status"], queryFn: () => status(), refetchInterval: 60000 });
  const info = st.data?.info as (Partial<GuestySyncInfo> & { error?: string }) | undefined;
  async function run() {
    setBusy(true);
    try {
      const r = await syncNow();
      toast.success(`Guesty: ${r.inserted} novas, ${r.updated} atualizadas, ${r.canceled} canceladas${r.created.length ? ` · ${r.created.length} apartamentos criados` : ""}`);
      qc.invalidateQueries();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Sincronização automática com a Guesty</h2>
          <p className="text-sm text-muted-foreground">A cada 15 minutos o painel busca na Guesty as reservas dos últimos 90 dias e futuras. Ele lança as que faltam, atualiza e cancela as que vieram da Guesty, liga os anúncios aos apartamentos, cria apartamentos novos e atualiza as fotos. Reservas da Stays e lançamentos manuais não são alterados.</p>
        </div>
        <Button onClick={run} disabled={busy}>{busy ? "Sincronizando…" : "Sincronizar agora"}</Button>
      </div>
      {st.data && (
        <div className="mt-3 space-y-2 text-sm">
          <p className={st.data.last_ok ? "text-muted-foreground" : "text-destructive"}>
            Última sincronização: {st.data.last_run_at ? new Date(st.data.last_run_at).toLocaleString("pt-BR") : "—"} · {st.data.last_ok ? "concluída" : `falhou${info?.error ? `: ${info.error}` : ""}`}
            {st.data.last_ok && info ? ` · ${info.inserted ?? 0} novas, ${info.updated ?? 0} atualizadas, ${info.canceled ?? 0} canceladas` : ""}
          </p>
          {!!info?.created?.length && <p>Apartamentos criados: <b>{info.created.join(", ")}</b> — designe o proprietário na aba Proprietários.</p>}
          {!!info?.manualListings?.length && (
            <details><summary className="cursor-pointer text-primary">{info.manualListings.length} anúncios ativos precisam de vínculo manual</summary>
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">{info.manualListings.map((m, i) => <li key={i}>{m.name} — {m.reason}</li>)}</ul>
            </details>
          )}
          {!!info?.skipped?.length && (
            <details><summary className="cursor-pointer text-primary">{info.skipped.length} reservas ficaram para conferência manual</summary>
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">{info.skipped.map((m, i) => <li key={i}>{m.apt} · {m.guest ?? "Hóspede"} · {m.dates} — {m.reason}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
