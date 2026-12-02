"use client";

import { Download, FileUp, Upload } from "lucide-react";
import { useDeferredValue, useMemo, useState, type ChangeEvent } from "react";
import { EmptyState, PageHeader, Paged, usePanel, useSite } from "@/platform/panel";
import { offerUndo } from "@/shared/ui/undo";
import { importTemplate, maxImportRows, planCounts, planImport, rowsToSend, type PlanRow } from "../domain/bulk";
import { wordKindLabel, wordKinds } from "../domain/entry";
import { Button, fieldClass, Notice } from "./controls";
import { ImportStopped, sendImport, undoCreated, useDictionary, type ImportResult } from "./use-dictionary";

type Status = PlanRow["status"];
const statusInfo: Record<Status, { label: string; plural: string; tone: string }> = {
  new: { label: "Nueva", plural: "Nuevas", tone: "text-accent-text" },
  change: { label: "Cambia", plural: "Cambian", tone: "text-warn-ink" },
  same: { label: "Ya está", plural: "Ya están", tone: "text-muted" },
  error: { label: "Con error", plural: "Con errores", tone: "text-danger" },
};
const order: Status[] = ["new", "change", "same", "error"];

/** Excel saves CSV in Windows-1252 unless told otherwise: a file that is not valid UTF-8 is read that way, so the accents survive. */
async function readFile(file: File) {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1252").decode(bytes); }
}

function download() {
  const url = URL.createObjectURL(new Blob([importTemplate], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "palabras-iqusion.csv" });
  link.click();
  URL.revokeObjectURL(url);
}

const plural = (count: number, one: string, many: string) => count === 1 ? one : `${count} ${many}`;

function resultMessage(result: ImportResult) {
  const parts = [
    result.created.length > 0 && plural(result.created.length, "una palabra nueva", "palabras nuevas"),
    result.updated.length > 0 && plural(result.updated.length, "un cambio", "cambios"),
  ].filter(Boolean);
  const notes = [
    result.conflicts > 0 && `${plural(result.conflicts, "Una palabra", "palabras")} no se cambió porque otra persona la editó mientras tanto.`,
  ].filter(Boolean);
  return `${parts.length ? `Se cargaron ${parts.join(" y ")}.` : "No había nada nuevo para cargar."}${notes.length ? ` ${notes.join(" ")}` : ""}`;
}

/** One row of the preview: its line in the file, what it holds and what will happen to it. */
function PreviewRow({ row }: { row: PlanRow }) {
  const cell = "h-11 px-3 align-middle";
  const info = statusInfo[row.status];
  if (row.status === "error") return <tr className="border-line not-first:border-t">
    <td className={`${cell} text-muted tabular-nums`}>{row.line}</td>
    <td className={`${cell} truncate text-ink`} colSpan={3}>{row.cells.filter(Boolean).join(" · ") || "—"}</td>
    <td className={`${cell} ${info.tone}`}>{row.message}</td>
  </tr>;
  const changes = row.status === "change" ? [
    row.existing.word.toLowerCase() !== row.input.word.toLowerCase() && (row.existing.word ? `palabra: ${row.existing.word} → ${row.input.word}` : "completa un borrador"),
    row.existing.kind !== row.input.kind && `tipo: ${wordKindLabel(row.existing.kind)} → ${wordKindLabel(row.input.kind)}`,
    row.existing.note !== row.input.note && "nota nueva",
  ].filter(Boolean).join(", ") : "";
  return <tr className="border-line not-first:border-t">
    <td className={`${cell} text-muted tabular-nums`}>{row.line}</td>
    <td className={`${cell} truncate font-medium text-ink`}>{row.input.word || <span className="font-normal text-muted italic">Por traducir</span>}</td>
    <td className={`${cell} truncate text-ink`}>{row.input.meaning}</td>
    <td className={`${cell} truncate text-muted`}>{wordKindLabel(row.input.kind)}</td>
    <td className={`${cell} ${info.tone}`}>{info.label}{changes && <span className="text-muted"> ({changes})</span>}</td>
  </tr>;
}

/**
 * Loads many words at once: a CSV file or a block pasted from a spreadsheet. Nothing is saved until the person reviews the preview — new, changes,
 * already there and errors, each with its line — and confirms. The server plans the rows again before writing. Deshacer deletes what was
 * created and puts back what was changed.
 */
export function ImportScreen() {
  const site = useSite();
  const { busy, setBusy } = usePanel();
  const { entries, error: loadError, load } = useDictionary(site.id);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [filter, setFilter] = useState<Status | "">("");
  const [error, setError] = useState("");
  const deferred = useDeferredValue(text);
  const plan = useMemo(() => entries && deferred.trim() ? planImport(deferred, entries) : null, [deferred, entries]);
  const counts = plan ? planCounts(plan) : null;
  const rows = plan ? plan.rows.filter(row => !filter || row.status === filter) : [];
  const toWrite = plan ? rowsToSend(plan) : [];

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (file.size > 5_000_000) { setError("El archivo es demasiado grande: cargalo en partes."); return; }
    setFileName(file.name);
    setText(await readFile(file));
    setFilter("");
  };

  const undo = (result: Pick<ImportResult, "created" | "updated">) => async () => {
    if (result.created.length) await undoCreated(site.id, result.created.map(entry => entry.id));
    let skipped = 0;
    for (const { before, after } of result.updated) {
      const response = await fetch(`/api/sites/${site.id}/dictionary`, {
        method: "PATCH", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: after.id, revision: after.revision, word: before.word, meaning: before.meaning, kind: before.kind, note: before.note }),
      });
      if (!response.ok) skipped += 1;
    }
    await load();
    return skipped ? `Se deshizo la carga, salvo ${plural(skipped, "un cambio", "cambios")} que otra persona editó después.` : "Se deshizo la carga.";
  };

  const confirm = async () => {
    if (!toWrite.length) return;
    setBusy(true);
    setError("");
    try {
      const result = await sendImport(site.id, toWrite);
      setText("");
      setFileName("");
      setFilter("");
      await load();
      if (result.created.length || result.updated.length) offerUndo(resultMessage(result), undo(result));
      else setError(resultMessage(result));
    } catch (failure) {
      setError((failure as Error).message);
      if (failure instanceof ImportStopped) {
        await load();
        offerUndo(`Se guardaron ${plural(failure.created.length, "una palabra", "palabras")} antes del error.`, undo({ created: failure.created, updated: [] }));
      }
    } finally {
      setBusy(false);
    }
  };

  return <>
    <PageHeader title="Cargar varias palabras" description="Desde un archivo CSV o pegando filas de una planilla. Antes de guardar ves qué entra, qué cambia y qué tiene errores." />
    <div className="grid gap-4">
      {loadError && <div className="grid justify-items-start gap-2"><Notice>{loadError}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
      <section className="grid gap-3 rounded-card border border-line bg-surface p-4" aria-labelledby="import-how">
        <h2 id="import-how" className="m-0 text-lg font-semibold text-ink">Cómo armar el archivo</h2>
        <p className="m-0 text-ink">Una palabra por fila, con estas columnas: <strong>palabra</strong> (en yhwhnez), <strong>significado</strong> (en español), <strong>tipo</strong> y <strong>nota</strong> (opcional). Si la primera fila dice los nombres de las columnas, pueden ir en cualquier orden; si no, van en ese orden.</p>
        <p className="m-0 text-sm text-muted">Tipos: {wordKinds.map(kind => kind.label.toLowerCase()).join(", ")}. También sirven abreviaturas como «sust.», «v.» o «adj.». Si una palabra ya está con el mismo significado, se actualizan su tipo y su nota; una nota vacía no borra la que había. Una fila sin palabra queda como borrador «Por traducir»; una fila con palabra completa el borrador que tiene ese significado.</p>
        <div><Button onClick={download}><Download size={18} aria-hidden="true" />Descargar plantilla</Button></div>
      </section>
      <section className="grid gap-3" aria-label="Archivo o filas">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-control cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink hover:bg-sunken has-focus-visible:outline-2 has-focus-visible:outline-focus">
            <FileUp size={18} aria-hidden="true" />Elegir archivo
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="sr-only" onChange={event => void pick(event)} disabled={busy} />
          </label>
          {fileName && <span className="text-muted">{fileName}</span>}
        </div>
        <label className="grid gap-1.5">
          <span className="font-semibold text-ink">O pegá las filas acá</span>
          <textarea value={text} onChange={event => { setText(event.target.value); setFileName(""); setFilter(""); }} rows={8} disabled={busy}
            placeholder={"iqusa\tagua\tsustantivo\nhelun\tcaminar\tverbo"} spellCheck={false}
            className={`${fieldClass} min-h-40 font-mono text-sm`} />
        </label>
      </section>
      {!entries && !loadError && text.trim() && <p className="m-0 text-muted" aria-busy="true">Cargando el diccionario para comparar…</p>}
      {plan && counts && <section className="grid gap-3" aria-labelledby="import-preview">
        <h2 id="import-preview" className="m-0 text-lg font-semibold text-ink">Vista previa</h2>
        <p className="m-0 text-sm text-muted">{plan.header ? "La primera fila se leyó como los nombres de las columnas." : "Sin fila de nombres: las columnas se leyeron en el orden palabra, significado, tipo, nota."}</p>
        {plan.tooMany && <Notice tone="warn">{`El archivo tiene más de ${maxImportRows} filas: se revisan solo las primeras ${maxImportRows}. Cargá el resto en otra tanda.`}</Notice>}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
          <Button aria-pressed={filter === ""} className={filter === "" ? "border-accent bg-accent-soft" : ""} onClick={() => setFilter("")}>Todas <span className="tabular-nums">{plan.rows.length}</span></Button>
          {order.map(status => <Button key={status} aria-pressed={filter === status} disabled={counts[status] === 0}
            className={filter === status ? "border-accent bg-accent-soft" : ""} onClick={() => setFilter(status)}>
            {statusInfo[status].plural} <span className="tabular-nums">{counts[status]}</span>
          </Button>)}
        </div>
        {rows.length === 0
          ? <EmptyState title="No hay filas para mostrar" text="Elegí otro filtro." />
          : <Paged rows={rows} resetKey={`${filter}|${deferred.length}`}>{page =>
            <table className="w-full table-fixed border-collapse text-left">
              <thead><tr className="text-xs text-muted">
                <th scope="col" className="w-14 border-b border-line px-3 py-2 font-medium">Fila</th>
                <th scope="col" className="border-b border-line px-3 py-2 font-medium">Yhwhnez</th>
                <th scope="col" className="border-b border-line px-3 py-2 font-medium">Español</th>
                <th scope="col" className="w-28 border-b border-line px-3 py-2 font-medium">Tipo</th>
                <th scope="col" className="w-48 border-b border-line px-3 py-2 font-medium sm:w-64">Qué pasa</th>
              </tr></thead>
              <tbody>{page.map(row => <PreviewRow key={row.line} row={row} />)}</tbody>
            </table>}</Paged>}
        {counts.error > 0 && <p className="m-0 text-sm text-muted">Las filas con errores no se cargan. Podés corregirlas en el archivo y volver a subirlo: lo que ya esté cargado aparece como «Ya está».</p>}
      </section>}
      {error && <Notice>{error}</Notice>}
      {plan && <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || toWrite.length === 0} onClick={() => void confirm()}>
          <Upload size={18} aria-hidden="true" />{busy ? "Cargando…" : toWrite.length ? `Cargar ${plural(toWrite.length, "una palabra", "palabras")}` : "Nada para cargar"}
        </Button>
        <Button disabled={busy} onClick={() => { setText(""); setFileName(""); setFilter(""); setError(""); }}>Empezar de nuevo</Button>
      </div>}
    </div>
  </>;
}
