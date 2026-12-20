// Server-only: two-way sync between the monthly billing spreadsheet (Google Sheets) and cleanings.
import { DEFAULT_CHECKLIST } from "@/modules/limpezas/lib/checklist";
import { assignKeys, lineFromRow, monthFromTitle, norm, rowFromLine, toIsoDate, usualPrice, type Extras, type SheetLine } from "@/modules/limpezas/lib/sheets";

const GW = "https://connector-gateway.lovable.dev/google_sheets/v4";
const READ_ROWS = 400;

function gwHeaders() {
  const lovable = process.env["LOVABLE_API_KEY"];
  const conn = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovable || !conn) throw new Error("Conexão com o Google Planilhas não configurada.");
  return { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": conn, "Content-Type": "application/json" };
}

async function gs<T = Record<string, unknown>>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(GW + path, {
    method: init?.method ?? "GET",
    headers: gwHeaders(),
    body: init?.body ? JSON.stringify(init.body) : null,
  });
  if (!res.ok) {
    const txt = await res.text();
    console.error(`Google Sheets ${res.status}: ${txt}`);
    throw new Error(`Google Planilhas respondeu ${res.status}: ${txt.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export function spreadsheetIdFrom(input: string) {
  const m = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1]! : input.trim();
}

type Meta = { properties: { title: string }; sheets: { properties: { sheetId: number; title: string; gridProperties?: { columnCount?: number } } }[] };

export async function readSpreadsheetMeta(id: string) {
  const meta = await gs<Meta>(`/spreadsheets/${id}?fields=properties.title,sheets.properties(sheetId,title,gridProperties.columnCount)`);
  return {
    title: meta.properties.title,
    tabs: meta.sheets.map((s) => ({ sheetId: s.properties.sheetId, title: s.properties.title, cols: s.properties.gridProperties?.columnCount ?? 9 })),
    month: monthFromTitle(meta.properties.title),
  };
}

const quote = (t: string) => `'${t.replace(/'/g, "''")}'`;
const colLetter = (n: number) => String.fromCharCode(64 + Math.max(1, Math.min(26, n)));

type BlockRow = { row: number; cells: unknown[]; line: SheetLine | null; free: boolean };
type FinalRow = { line: SheetLine; cleaningId?: string; changed?: boolean };

function parseBlock(values: unknown[][]) {
  const rows: BlockRow[] = [];
  let end = 1;
  for (let i = 1; i < values.length; i++) {
    const r = values[i] ?? [];
    if (r.every((v) => v === "" || v == null)) break;
    const a = r[0];
    if (a !== "" && a != null && !toIsoDate(a)) break; // summary block starts
    end = i + 1;
    const line = lineFromRow(r);
    const free = (a === "" || a == null) && (r[1] === "" || r[1] == null);
    rows.push({ row: i + 1, cells: r, line, free });
  }
  return { rows, end };
}

type Cleaning = {
  id: string;
  apartment_id: string;
  scheduled_date: string;
  cleaning_type: string;
  price: number;
  status: string;
  extras: Extras;
  sheet_key: string | null;
  sheet_dirty: boolean;
};

const sameExtras = (a: Extras, b: Extras) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

export async function runSheetSync() {
  const { supabaseAdmin: sb } = await import("@/modules/limpezas/integrations/supabase/client.server");
  const { data: cfg } = await sb.from("sheet_sync").select("*").eq("id", 1).maybeSingle();
  if (!cfg?.spreadsheet_id) throw new Error("Nenhuma planilha de faturamento configurada.");
  const sid = cfg.spreadsheet_id;
  const report = { tabs: 0, created: 0, updated: 0, cancelled: 0, sentNew: 0, sentChanged: 0, removedFromSheet: 0, apartmentsCreated: 0, errors: [] as string[] };

  try {
    const meta = await readSpreadsheetMeta(sid);
    const { data: companies } = await sb.from("companies").select("id, name, sheet_tab").not("sheet_tab", "is", null);
    const linked = (companies ?? [])
      .map((c) => ({ ...c, tab: meta.tabs.find((t) => t.title === c.sheet_tab) ?? meta.tabs.find((t) => norm(t.title) === norm(c.sheet_tab)) }))
      .filter((c) => {
        if (!c.tab) report.errors.push(`Aba "${c.sheet_tab}" (${c.name}) não existe na planilha.`);
        return !!c.tab;
      });
    if (!linked.length) throw new Error("Nenhuma empresa ligada a uma aba da planilha.");

    const got = await gs<{ valueRanges: { values?: unknown[][] }[] }>(
      `/spreadsheets/${sid}/values:batchGet?` +
        new URLSearchParams([
          ["valueRenderOption", "FORMULA"],
          ["dateTimeRenderOption", "SERIAL_NUMBER"],
          ...linked.map((c) => ["ranges", `${quote(c.tab!.title)}!A1:${colLetter(Math.max(9, c.tab!.cols))}${READ_ROWS}`]),
        ]).toString(),
    );

    const today = new Date().toISOString().slice(0, 10);
    const month = meta.month ?? today.slice(0, 7);
    const monthStart = `${month}-01`;
    const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const { data: settingsRow } = await sb.from("app_settings").select("checklist").eq("id", 1).maybeSingle();
    const template = ((settingsRow?.checklist as string[] | undefined) ?? DEFAULT_CHECKLIST).map((label) => ({ label, done: false }));

    const valueUpdates: { range: string; values: unknown[][] }[] = [];
    const structural: Record<string, unknown>[] = [];
    const afterRows: { range: string; values: unknown[][] }[] = [];
    const keyUpdates: { id: string; key: string | null; dirtyOff: boolean }[] = [];

    for (let ci = 0; ci < linked.length; ci++) {
      const comp = linked[ci]!;
      const tab = comp.tab!;
      const values = got.valueRanges[ci]?.values ?? [];
      const { rows } = parseBlock(values);
      report.tabs++;

      // Apartments of this company, creating missing units from the sheet.
      const { data: aptRows } = await sb.from("apartments").select("id, name").eq("company_id", comp.id);
      const apts = new Map((aptRows ?? []).map((a) => [norm(a.name), a]));
      const aptName = new Map((aptRows ?? []).map((a) => [a.id, a.name]));
      const units = new Map<string, { name: string; lines: SheetLine[] }>();
      for (const r of rows) {
        const unit = String(r.cells[1] ?? "").trim();
        if (!unit) continue;
        const u = units.get(norm(unit)) ?? { name: unit, lines: [] };
        if (r.line) u.lines.push(r.line);
        units.set(norm(unit), u);
      }
      const missing = [...units.entries()].filter(([k]) => !apts.has(k));
      if (missing.length) {
        const { data: ins, error } = await sb.from("apartments").insert(missing.map(([, u]) => ({ company_id: comp.id, name: u.name }))).select("id, name");
        if (error) report.errors.push(`${comp.name}: ${error.message}`);
        for (const a of ins ?? []) {
          apts.set(norm(a.name), a);
          aptName.set(a.id, a.name);
        }
        report.apartmentsCreated += ins?.length ?? 0;
      }
      // The sheet's usual price becomes the apartment's own price (only when none is set yet).
      const aptIds = [...apts.values()].map((a) => a.id);
      const { data: ownPrices } = await sb.from("apartment_prices").select("apartment_id").in("apartment_id", aptIds);
      const hasPrice = new Set((ownPrices ?? []).map((p) => p.apartment_id));
      const newPrices = [...units.entries()]
        .map(([k, u]) => ({ apt: apts.get(k), price: usualPrice(u.lines) }))
        .filter((x) => x.apt && x.price && !hasPrice.has(x.apt.id))
        .map((x) => ({ apartment_id: x.apt!.id, price: x.price! }));
      if (newPrices.length) await sb.from("apartment_prices").insert(newPrices);

      // Cleanings of this company in the sheet's month (plus any already tied to a row).
      const { data: clRows } = await sb
        .from("cleanings")
        .select("id, apartment_id, scheduled_date, cleaning_type, price, status, extras, sheet_key, sheet_dirty")
        .in("apartment_id", aptIds)
        .or(`sheet_key.not.is.null,and(scheduled_date.gte.${monthStart},scheduled_date.lte.${monthEnd})`);
      const cleanings = (clRows ?? []) as unknown as Cleaning[];
      const byKey = new Map(cleanings.filter((c) => c.sheet_key).map((c) => [`${c.apartment_id}|${c.sheet_key}`, c]));
      const matched = new Set<string>();

      const dataRows = assignKeys(rows.filter((r) => r.line).map((r) => ({ ...r, date: r.line!.date, unit: r.line!.unit })));
      const deletes: number[] = [];
      const finalRows = new Map<number, FinalRow>(); // by current row number
      const toCreate: { row: number; c: Record<string, unknown> }[] = [];

      for (const r of dataRows) {
        const apt = apts.get(norm(r.unit))!;
        const c = byKey.get(`${apt.id}|${r.key}`);
        if (c) matched.add(c.id);
        if (c && c.sheet_dirty) {
          if (c.status === "cancelada" || c.status === "solicitada") {
            deletes.push(r.row);
            keyUpdates.push({ id: c.id, key: null, dirtyOff: true });
            continue;
          }
          const line: SheetLine = { date: c.scheduled_date, unit: aptName.get(c.apartment_id) ?? r.unit, type: c.cleaning_type, price: Number(c.price), extras: c.extras ?? {} };
          valueUpdates.push({ range: `${quote(tab.title)}!A${r.row}:H${r.row}`, values: [rowFromLine(line)] });
          finalRows.set(r.row, { line, cleaningId: c.id, changed: true });
          report.sentChanged++;
        } else if (c) {
          const l = r.line!;
          const status = c.status === "cancelada" ? (l.date < today ? "concluida" : "agendada") : c.status;
          if (Number(c.price) !== l.price || c.cleaning_type !== l.type || !sameExtras(c.extras, l.extras) || status !== c.status) {
            await sb.from("cleanings").update({ price: l.price, cleaning_type: l.type, extras: l.extras as never, status: status as never }).eq("id", c.id);
            report.updated++;
          }
          finalRows.set(r.row, { line: l, cleaningId: c.id });
        } else {
          const l = r.line!;
          const done = l.date < today;
          toCreate.push({
            row: r.row,
            c: {
              apartment_id: apt.id,
              scheduled_date: l.date,
              scheduled_time: "11:00",
              cleaning_type: l.type,
              status: done ? "concluida" : "agendada",
              completed_at: done ? `${l.date}T15:00:00Z` : null,
              price: l.price,
              cleaner_pay: 0,
              checklist: template,
              extras: l.extras,
              sheet_key: r.key,
              source: "planilha",
            },
          });
          finalRows.set(r.row, { line: l });
        }
      }

      if (toCreate.length) {
        const { data: ins, error } = await sb.from("cleanings").insert(toCreate.map((x) => x.c) as never).select("id, apartment_id, sheet_key");
        if (error) report.errors.push(`${comp.name}: ${error.message}`);
        for (const x of toCreate) {
          const hit = ins?.find((i) => i.apartment_id === x.c["apartment_id"] && i.sheet_key === x.c["sheet_key"]);
          if (hit) finalRows.get(x.row)!.cleaningId = hit.id;
        }
        report.created += ins?.length ?? 0;
      }

      // Cleanings in the app that are not in the sheet.
      const pending: FinalRow[] = [];
      for (const c of cleanings) {
        if (matched.has(c.id)) continue;
        const inMonth = c.scheduled_date >= monthStart && c.scheduled_date <= monthEnd;
        if (!inMonth) continue;
        if (c.status === "cancelada" || c.status === "solicitada") {
          if (c.sheet_key || c.sheet_dirty) keyUpdates.push({ id: c.id, key: null, dirtyOff: true });
          continue;
        }
        if (c.sheet_key && !c.sheet_dirty) {
          // Row was removed from the sheet → cancel in the app.
          await sb.from("cleanings").update({ status: "cancelada" as never, sheet_key: null }).eq("id", c.id);
          report.cancelled++;
          continue;
        }
        pending.push({ line: { date: c.scheduled_date, unit: aptName.get(c.apartment_id) ?? "", type: c.cleaning_type, price: Number(c.price), extras: c.extras ?? {} }, cleaningId: c.id });
      }

      // Write: deletions (bottom-up) first.
      deletes.sort((a, b) => b - a);
      for (const d of deletes) structural.push({ deleteDimension: { range: { sheetId: tab.sheetId, dimension: "ROWS", startIndex: d - 1, endIndex: d } } });
      report.removedFromSheet += deletes.length;
      const shift = (n: number) => n - deletes.filter((d) => d < n).length;

      // New rows go into empty template rows, else are inserted in date order inside the data block,
      // so the summary formulas below keep covering them.
      type Live = { row: number; date: string; fr: FinalRow; cells?: unknown[] | undefined; write?: "new" | "moved" };
      const cellsByRow = new Map(rows.map((r) => [r.row, r.cells]));
      const live: Live[] = [...finalRows.entries()].map(([rowNo, fr]) => ({ row: shift(rowNo), date: fr.line.date, fr, cells: cellsByRow.get(rowNo) }));
      const freeRows = rows.filter((r) => r.free).map((r) => shift(r.row));
      pending.sort((a, b) => a.line.date.localeCompare(b.line.date));
      for (const p of pending) {
        report.sentNew++;
        const freeRow = freeRows.shift();
        if (freeRow != null) {
          live.push({ row: freeRow, date: p.line.date, fr: p, write: "new" });
          continue;
        }
        const data = [...live].sort((a, b) => a.row - b.row);
        const next = data.find((l) => l.date > p.line.date);
        const last = data[data.length - 1];
        const at = next ? next.row : last ? last.row : 2;
        structural.push({ insertDimension: { range: { sheetId: tab.sheetId, dimension: "ROWS", startIndex: at - 1, endIndex: at }, inheritFromBefore: at > 2 } });
        for (const l of live) if (l.row >= at) l.row++;
        if (!next && last) {
          // Inserted above the last row: move the last row's content up and put the new one at the bottom.
          last.row = at;
          last.write = last.write ?? "moved";
          live.push({ row: at + 1, date: p.line.date, fr: p, write: "new" });
        } else live.push({ row: at, date: p.line.date, fr: p, write: "new" });
      }
      const width = Math.min(26, tab.cols);
      for (const l of live) {
        if (!l.write) continue;
        const n = l.row;
        const base = l.write === "new" || l.fr.changed || !l.cells ? rowFromLine(l.fr.line) : l.cells.slice(0, 8).map((v) => v ?? "");
        const rest = l.write === "moved" && l.cells ? l.cells.slice(9, width) : [];
        const out: unknown[] = [...base, `=SUM(C${n}:H${n})`, ...rest.map((v) => v ?? "")];
        while (out.length < width) out.push("");
        afterRows.push({ range: `${quote(tab.title)}!A${n}:${colLetter(width)}${n}`, values: [out.slice(0, width)] });
      }

      // Recompute row keys in final sheet order and tie each cleaning to its row.
      const ordered = live.sort((a, b) => a.row - b.row).map((l) => l.fr);
      const keyed = assignKeys(ordered.map((o) => ({ ...o, date: o.line.date, unit: o.line.unit })));
      const current = new Map(cleanings.map((c) => [c.id, c]));
      for (const k of keyed) {
        if (!k.cleaningId) continue;
        const c = current.get(k.cleaningId);
        if (!c || c.sheet_key !== k.key || c.sheet_dirty) keyUpdates.push({ id: k.cleaningId, key: k.key, dirtyOff: true });
      }
    }

    if (valueUpdates.length) await gs(`/spreadsheets/${sid}/values:batchUpdate`, { method: "POST", body: { valueInputOption: "USER_ENTERED", data: valueUpdates } });
    if (structural.length) await gs(`/spreadsheets/${sid}:batchUpdate`, { method: "POST", body: { requests: structural } });
    if (afterRows.length) await gs(`/spreadsheets/${sid}/values:batchUpdate`, { method: "POST", body: { valueInputOption: "USER_ENTERED", data: afterRows } });

    // Two passes so swapped keys never collide on the unique index.
    const changing = keyUpdates.filter((k) => k.key);
    for (const k of changing) await sb.from("cleanings").update({ sheet_key: null }).eq("id", k.id);
    for (const k of keyUpdates) await sb.from("cleanings").update({ sheet_key: k.key, sheet_dirty: false }).eq("id", k.id);

    await sb.from("sheet_sync").update({
      title: meta.title,
      month,
      last_sync_at: new Date().toISOString(),
      last_status: report.errors.length ? report.errors.join(" · ") : `OK · ${report.created} nova(s), ${report.updated} atualizada(s), ${report.sentNew + report.sentChanged} enviada(s) à planilha`,
    }).eq("id", 1);
    return report;
  } catch (e) {
    const msg = (e as Error).message;
    await sb.from("sheet_sync").update({ last_sync_at: new Date().toISOString(), last_status: "Erro: " + msg }).eq("id", 1);
    throw e;
  }
}
