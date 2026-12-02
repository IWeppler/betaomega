"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState, PageHeader, Paged, SearchBox, SideSheet, usePanel, useSite } from "@/platform/panel";
import { deferChange, offerUndo } from "@/shared/ui/undo";
import { entryName, filterEntries, isDraft, isRequested, kindCounts, wordKindLabel, wordKinds, type Entry, type EntryFilter, type EntryInput, type WordKind } from "../domain/entry";
import { Button, fieldClass, Notice } from "./controls";
import { EntryForm } from "./entry-form";
import { useDictionary } from "./use-dictionary";

const cell = "h-11 px-3 align-middle";

/**
 * The panel section of a dictionary site: the words with a search in both languages and a filter by kind, and each word's form in the side sheet.
 * Every change can be undone from the notice: a new word is deleted, an edit saved back, and a deletion waits a few seconds before it is made.
 */
export function DictionaryScreen() {
  const site = useSite();
  const { flushRef } = usePanel();
  const { entries, error, load, create, update, remove } = useDictionary(site.id);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<WordKind | "">("");
  const [status, setStatus] = useState<NonNullable<EntryFilter["status"]>>("");
  const [editing, setEditing] = useState<{ entry: Entry | null; key: string } | null>(null);
  // Deletions waiting for their notice to end: hidden from the list until then, back if the person undoes.
  const [leaving, setLeaving] = useState<string[]>([]);

  const shown = (entries ?? []).filter(entry => !leaving.includes(entry.id));
  const rows = filterEntries(shown, { query, kind, status });
  const counts = kindCounts(shown);
  const drafts = shown.filter(isDraft).length;
  const requested = shown.filter(isRequested).length;
  // The phone notice of a requested word opens …/palabras#pedidas: the list starts on that filter.
  useEffect(() => {
    if (window.location.hash === "#pedidas") void Promise.resolve().then(() => setStatus("requested"));
  }, []);

  const save = (entry: Entry | null) => async (input: EntryInput) => {
    if (!entry) {
      const created = await create(crypto.randomUUID(), input);
      offerUndo(`Se agregó «${entryName(created)}».`, async () => { await remove(created.id); });
      return;
    }
    const saved = await update(entry.id, entry.revision, input);
    offerUndo(`Se guardó «${entryName(saved)}».`, async () => {
      try { await update(saved.id, saved.revision, { word: entry.word, meaning: entry.meaning, kind: entry.kind, note: entry.note }); }
      catch { throw new Error("No se pudo deshacer: otra persona cambió esta palabra después."); }
    });
  };

  const erase = (entry: Entry) => {
    setEditing(null);
    setLeaving(ids => [...ids, entry.id]);
    const settle = () => setLeaving(ids => ids.filter(id => id !== entry.id));
    deferChange({
      message: `Se va a eliminar «${entryName(entry)}».`,
      commit: async () => { await remove(entry.id); return `Se eliminó «${entryName(entry)}».`; },
      onSettled: settle,
    });
  };

  const open = (entry: Entry | null) => void flushRef.current().then(ok => { if (ok) setEditing({ entry, key: entry?.id ?? crypto.randomUUID() }); });

  return <>
    <PageHeader
      title="Palabras"
      description={entries ? `${shown.length - drafts === 1 ? "Una palabra" : `${shown.length - drafts} palabras`} en el diccionario${drafts ? `; ${drafts} por traducir (sin la palabra en yhwhnez, no se ven en el sitio)` : ""}.` : undefined}
      actions={entries && <Button variant="primary" onClick={() => open(null)}><Plus size={18} aria-hidden="true" />Nueva palabra</Button>}
    />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {!entries && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {entries && (shown.length === 0
      ? <EmptyState title="Todavía no hay palabras" text="Cargá la primera con el botón Nueva palabra." />
      : <section className="grid gap-3" aria-label="Lista de palabras">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_15rem_14rem] sm:items-center">
          <SearchBox value={query} onChange={setQuery} label="Buscar en yhwhnez o en español" />
          <label className="grid">
            <span className="sr-only">Estado</span>
            <select className={fieldClass} value={status} onChange={event => setStatus(event.target.value as typeof status)}>
              <option value="">Todas ({shown.length})</option>
              <option value="drafts">Por traducir ({drafts})</option>
              <option value="requested">Pedidas en el traductor ({requested})</option>
              <option value="done">Traducidas ({shown.length - drafts})</option>
            </select>
          </label>
          <label className="grid">
            <span className="sr-only">Tipo de palabra</span>
            <select className={fieldClass} value={kind} onChange={event => setKind(event.target.value as WordKind | "")}>
              <option value="">Todos los tipos ({shown.length})</option>
              {wordKinds.map(item => <option key={item.id} value={item.id}>{item.plural} ({counts[item.id]})</option>)}
            </select>
          </label>
        </div>
        {rows.length === 0 && <EmptyState title="No encontramos esa palabra" text="Probá con otra búsqueda o con otro tipo." />}
        {rows.length > 0 && <Paged rows={rows} resetKey={`${query}|${kind}|${status}`}>{page =>
          <table className="w-full table-fixed border-collapse text-left">
            <thead><tr>
              <th scope="col" className="border-b border-line px-3 py-2 text-xs font-medium text-muted">Yhwhnez</th>
              <th scope="col" className="border-b border-line px-3 py-2 text-xs font-medium text-muted">Español</th>
              <th scope="col" className="w-32 border-b border-line px-3 py-2 text-xs font-medium text-muted sm:w-40">Tipo</th>
            </tr></thead>
            <tbody>
              {page.map(entry => <tr key={entry.id} aria-selected={editing?.entry?.id === entry.id} className="border-line not-first:border-t hover:bg-sunken/60 aria-selected:bg-accent-soft">
                <th scope="row" className={`${cell} pl-1 font-medium`}>
                  <button type="button" onClick={() => open(entry)} className="flex min-h-10 w-full items-center rounded-control px-2 text-left text-ink">
                    {entry.word ? <span className="truncate">{entry.word}</span> : <span className="truncate font-normal text-muted italic">Por traducir</span>}
                    {isRequested(entry) && <span className="ml-2 shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">Pedida</span>}
                  </button>
                </th>
                <td className={`${cell} truncate text-ink`}>{entry.meaning}</td>
                <td className={`${cell} truncate text-muted`}>{wordKindLabel(entry.kind)}</td>
              </tr>)}
            </tbody>
          </table>}</Paged>}
      </section>)}
    {/* A click outside or Escape asks the open form first (save, discard or keep editing). */}
    <SideSheet onClose={() => void flushRef.current().then(ok => { if (ok) setEditing(null); })}>
      {entries && editing && <EntryForm key={editing.key} entry={editing.entry} onSave={save(editing.entry)}
        onDelete={editing.entry ? () => erase(editing.entry!) : undefined} onDone={() => setEditing(null)} />}
    </SideSheet>
  </>;
}
