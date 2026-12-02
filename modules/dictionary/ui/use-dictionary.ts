"use client";

import { useCallback, useEffect, useState } from "react";
import { cleanEntries, cleanEntry, type Entry, type EntryInput } from "../domain/entry";

/** Every route of this module answers `{ error }` with a message for the person, so that message is what gets thrown. */
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return data;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const entryOf = (data: { entry?: unknown }) => {
  const entry = cleanEntry(data.entry);
  if (!entry) throw new Error("El servidor no devolvió la palabra guardada. Recargá la lista.");
  return entry;
};

/** The site's words, loaded once the screen is on, and the writes, each of one entry. `load` reads them again. */
export function useDictionary(siteId: string) {
  const url = `/api/sites/${siteId}/dictionary`;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setEntries(cleanEntries((await request<{ entries: unknown }>(url)).entries));
      setError("");
    } catch (failure) { setError((failure as Error).message); }
  }, [url]);
  // After the effect, not in it: the first read starts once the screen is on.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const put = (entry: Entry) => setEntries(list => list && [...list.filter(item => item.id !== entry.id), entry]);
  const drop = (id: string) => setEntries(list => list && list.filter(item => item.id !== id));
  const create = async (id: string, input: EntryInput) => { const entry = entryOf(await request(url, json("POST", { ...input, id }))); put(entry); return entry; };
  const update = async (id: string, revision: number, input: EntryInput) => { const entry = entryOf(await request(url, json("PATCH", { ...input, id, revision }))); put(entry); return entry; };
  const remove = async (id: string) => { await request(url, json("DELETE", { id })); drop(id); };
  return { entries, error, load, create, update, remove };
}

/** What a bulk upload wrote: the new entries, and each changed one with the version it had, so Deshacer can put it back. */
export type ImportResult = { created: Entry[]; updated: { before: Entry; after: Entry }[]; unchanged: number; conflicts: number; errors: number };

/** A bulk upload that stopped halfway: its message, and the new entries already written (to undo them). */
export class ImportStopped extends Error {
  constructor(message: string, readonly created: Entry[]) { super(message); }
}

/** Sends the rows of a bulk upload; throws ImportStopped (with what was written) or an Error with a message for the person. */
export async function sendImport(siteId: string, rows: EntryInput[]): Promise<ImportResult> {
  const response = await fetch(`/api/sites/${siteId}/dictionary/import`, { cache: "no-store", ...json("POST", { rows }) });
  const data = await response.json().catch(() => null) as ({ error?: string; created?: unknown; updated?: { before?: unknown; after?: unknown }[] } & Partial<ImportResult>) | null;
  if (!response.ok || !data) {
    const created = cleanEntries(data?.created);
    const message = data?.error ?? "No se pudo completar. Probá de nuevo.";
    throw created.length ? new ImportStopped(message, created) : new Error(message);
  }
  const updated = (data.updated ?? []).flatMap(item => {
    const before = cleanEntry(item.before), after = cleanEntry(item.after);
    return before && after ? [{ before, after }] : [];
  });
  return { created: cleanEntries(data.created), updated, unchanged: Number(data.unchanged) || 0, conflicts: Number(data.conflicts) || 0, errors: Number(data.errors) || 0 };
}

/** Deletes the entries a bulk upload created. */
export const undoCreated = (siteId: string, ids: string[]) => request(`/api/sites/${siteId}/dictionary/import/undo`, json("POST", { ids }));
