import "server-only";
import { siteTable, SupabaseError } from "@/platform/db";
import { cleanEntries, DictionaryValidationError, type Entry, type EntryInput } from "../domain/entry";
import { maxReportsPerHour, reportDrafts, reportNote } from "../domain/report";

// Server-only access to the dictionary (supabase/schema.sql, «Diccionario de Iqusion»). Every call is scoped to one site.

type Row = { id: string; word: string; meaning: string; kind: string; note: string; revision: number };

const missing = "Falta la tabla dictionary_entries en Supabase. Corré supabase/schema.sql en el SQL Editor.";
const entries = (siteId: string) => siteTable<Row>("dictionary_entries", siteId, missing);
const columns = "select=id,word,meaning,kind,note,revision";
/** PostgREST answers at most a thousand rows per request in Supabase: the list is read in pages of that size. */
const page = 1000;

/** Somebody else changed or deleted the entry since it was read. */
export class EntryConflictError extends Error {}

/** A save that repeats a word with the same meaning: the unique index refuses it (code 23505), and the person reads why. */
async function guarded<T>(input: EntryInput | "batch", write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof SupabaseError && error.message.includes("23505")) {
      throw new DictionaryValidationError(input === "batch"
        ? "Otra persona cargó algunas de estas palabras mientras revisabas. Volvé a revisar el archivo."
        : `Ya está «${input.word}» con el significado «${input.meaning}».`);
    }
    throw error;
  }
}

/** Every entry of the site, in no particular order (the screens sort them). */
export async function readEntries(siteId: string): Promise<Entry[]> {
  const all: Row[] = [];
  for (let offset = 0; ; offset += page) {
    const rows = await entries(siteId)(`${columns}&order=id.asc&limit=${page}&offset=${offset}`);
    all.push(...rows);
    if (rows.length < page) break;
  }
  return cleanEntries(all);
}

/** A new entry with the id the panel chose, so its undo can delete it. */
export async function createEntry(siteId: string, id: string, input: EntryInput): Promise<Entry> {
  const rows = await guarded(input, () => entries(siteId)(columns, { method: "POST", body: JSON.stringify({ id, ...input }) }));
  return cleanEntries(rows)[0];
}

/** Saves over `revision` only (one statement, docs/PATTERNS.md pattern 4). Throws EntryConflictError when that version is no longer there. */
export async function updateEntry(siteId: string, id: string, revision: number, input: EntryInput): Promise<Entry> {
  const body = JSON.stringify({ ...input, revision: revision + 1, updated_at: new Date().toISOString() });
  const rows = await guarded(input, () => entries(siteId)(`id=eq.${id}&revision=eq.${revision}&${columns}`, { method: "PATCH", body }));
  if (!rows.length) throw new EntryConflictError("Otra persona cambió o eliminó esta palabra mientras la editabas. Recargá la lista.");
  return cleanEntries(rows)[0];
}

/** Deletes one entry. Deleting one that is already gone is not an error. */
export async function deleteEntry(siteId: string, id: string): Promise<void> {
  await entries(siteId)(`id=eq.${id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, n) => list.slice(n * size, (n + 1) * size));

/** Deletes many entries (the undo of a bulk upload), a hundred per request so the address stays short. */
export async function deleteEntries(siteId: string, ids: string[]): Promise<void> {
  for (const part of chunks(ids, 100)) await entries(siteId)(`id=in.(${part.join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

/** A bulk write that stopped halfway: what was written before the failure, so the person is told the truth. */
export class PartialImportError extends Error {
  constructor(readonly created: Entry[], readonly updated: number, readonly cause: unknown) { super("partial import"); }
}

/**
 * Writes a bulk upload: the new entries in batches of 500 (one request each), then the changes one by one over the revision that was read, a
 * few at a time. A change somebody else saved in between is left out (`conflicts`) instead of overwriting theirs.
 */
export async function importEntries(siteId: string, created: EntryInput[], changed: { id: string; revision: number; input: EntryInput }[]) {
  const written: Entry[] = [];
  const updated: { before: { id: string; revision: number }; after: Entry }[] = [];
  let conflicts = 0;
  try {
    for (const part of chunks(created, 500)) {
      const body = JSON.stringify(part.map(input => ({ id: crypto.randomUUID(), ...input })));
      written.push(...cleanEntries(await guarded("batch", () => entries(siteId)(columns, { method: "POST", body }))));
    }
    for (const part of chunks(changed, 8)) {
      await Promise.all(part.map(async change => {
        try {
          const after = await updateEntry(siteId, change.id, change.revision, change.input);
          updated.push({ before: { id: change.id, revision: change.revision }, after });
        } catch (error) {
          if (error instanceof EntryConflictError) conflicts += 1;
          else throw error;
        }
      }));
    }
  } catch (error) {
    throw new PartialImportError(written, updated.length, error);
  }
  return { created: written, updated, conflicts };
}

/** The site already took maxReportsPerHour requested words in the last hour. */
export class ReportLimitError extends Error {}

/**
 * Adds the words a visitor asked for from the translator as drafts «Por traducir», leaving out the ones any entry already means. Answers the
 * words added. A word somebody else asked for at the same moment (the unique index refuses it) is simply already there.
 */
export async function addReportedWords(siteId: string, words: string[]): Promise<string[]> {
  const drafts = reportDrafts(words, await readEntries(siteId));
  if (!drafts.length) return [];
  const since = new Date(Date.now() - 3600_000).toISOString();
  const recent = await entries(siteId)(`note=eq.${encodeURIComponent(reportNote)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=${maxReportsPerHour}`);
  if (recent.length + drafts.length > maxReportsPerHour) throw new ReportLimitError("Recibimos muchos pedidos en la última hora. Probá de nuevo más tarde.");
  const rows = (list: EntryInput[]) => JSON.stringify(list.map(input => ({ id: crypto.randomUUID(), ...input })));
  try {
    await entries(siteId)("select=id", { method: "POST", body: rows(drafts) });
    return drafts.map(draft => draft.meaning);
  } catch (error) {
    if (!(error instanceof SupabaseError && error.message.includes("23505"))) throw error;
  }
  const added: string[] = [];
  for (const draft of drafts) {
    try { await entries(siteId)("select=id", { method: "POST", body: rows([draft]) }); added.push(draft.meaning); } catch (error) {
      if (!(error instanceof SupabaseError && error.message.includes("23505"))) throw error;
    }
  }
  return added;
}
