// The words of a dictionary site (Iqusion): each entry is a word in yhwhnez, its meaning in Spanish and its kind. Pure code shared by the
// panel, the API and the public site.

/** The kinds of word, in the order the filters show them. Their ids are stored: renaming one needs a migration (supabase/schema.sql). */
export const wordKinds = [
  { id: "sustantivo", label: "Sustantivo", plural: "Sustantivos" },
  { id: "verbo", label: "Verbo", plural: "Verbos" },
  { id: "adjetivo", label: "Adjetivo", plural: "Adjetivos" },
  { id: "adverbio", label: "Adverbio", plural: "Adverbios" },
  { id: "pronombre", label: "Pronombre", plural: "Pronombres" },
  { id: "preposicion", label: "Preposición", plural: "Preposiciones" },
  { id: "conjuncion", label: "Conjunción", plural: "Conjunciones" },
  { id: "conector", label: "Conector", plural: "Conectores" },
  { id: "articulo", label: "Artículo", plural: "Artículos" },
  { id: "interjeccion", label: "Interjección", plural: "Interjecciones" },
  { id: "numero", label: "Número", plural: "Números" },
  { id: "frase", label: "Frase", plural: "Frases" },
] as const;
export type WordKind = (typeof wordKinds)[number]["id"];
export const wordKindIds = wordKinds.map(kind => kind.id) as WordKind[];
export const isWordKind = (value: unknown): value is WordKind => typeof value === "string" && (wordKindIds as string[]).includes(value);
export const wordKindLabel = (kind: WordKind) => wordKinds.find(item => item.id === kind)!.label;

/** What a person writes for one entry. An empty `word` is a draft: the meaning waits for its word in yhwhnez (see isDraft). */
export type EntryInput = { word: string; meaning: string; kind: WordKind; note: string };
/** A stored entry. `revision` grows with each save, so two people editing the same word never overwrite each other unknowingly. */
export type Entry = EntryInput & { id: string; revision: number };

export const entryLimits = { word: 120, meaning: 300, note: 1000 } as const;

export class DictionaryValidationError extends Error {}

const oneLine = (value: unknown) => (typeof value === "string" ? value : "").replace(/\s+/g, " ").trim();

/** An entry as a person wrote it, cleaned (spaces collapsed, ends trimmed) and checked. Throws a message written for them. */
export function cleanEntryInput(value: unknown): EntryInput {
  const raw = (value ?? {}) as Record<string, unknown>;
  const word = oneLine(raw.word);
  const meaning = oneLine(raw.meaning);
  const note = (typeof raw.note === "string" ? raw.note : "").trim();
  if (!meaning) throw new DictionaryValidationError("Falta el significado en español.");
  if (!isWordKind(raw.kind)) throw new DictionaryValidationError("Elegí el tipo de palabra.");
  if (word.length > entryLimits.word) throw new DictionaryValidationError(`La palabra puede tener hasta ${entryLimits.word} letras.`);
  if (meaning.length > entryLimits.meaning) throw new DictionaryValidationError(`El significado puede tener hasta ${entryLimits.meaning} letras.`);
  if (note.length > entryLimits.note) throw new DictionaryValidationError(`La nota puede tener hasta ${entryLimits.note} letras.`);
  return { word, meaning, kind: raw.kind, note };
}

/** A meaning in Spanish still waiting for its word in yhwhnez: listed in the panel as «Por traducir», left out of the public site. */
export const isDraft = (entry: { word: string }) => !entry.word.trim();
/** A word as the public site shows it: only its first letter in capitals ("HAKUNA" and "hakuna" read "Hakuna"). Stored words keep what was loaded. */
export const displayWord = (word: string) => {
  const lower = word.toLocaleLowerCase("es");
  return lower.charAt(0).toLocaleUpperCase("es") + lower.slice(1);
};
/** How an entry is named in notices and titles: its word, or its meaning while it is a draft. */
export const entryName = (entry: { word: string; meaning: string }) => entry.word || entry.meaning;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isEntryId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);

/** Lower case and without accents, so "canción" is found by "cancion" and "Canción". */
export const searchKey = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });
/** Alphabetical by the word in yhwhnez, then by meaning. Drafts go after every word, by their meaning. */
export const byWord = <T extends EntryInput>(a: T, b: T) =>
  Number(isDraft(a)) - Number(isDraft(b)) || collator.compare(a.word, b.word) || collator.compare(a.meaning, b.meaning);

/** `status`: "" every entry, "drafts" the ones waiting for their word, "requested" those of them asked for in the translator, "done" the translated. */
export type EntryFilter = { query?: string; kind?: WordKind | ""; status?: "" | "drafts" | "requested" | "done" };

/** The note a word asked for in the translator carries (domain/report.ts writes it). Kept here so the panel can tell those drafts apart. */
export const requestedNote = "Pedida desde el traductor. Revisá el tipo.";
/** A draft a visitor asked for from the translator. */
export const isRequested = (entry: { word: string; note: string }) => isDraft(entry) && entry.note === requestedNote;

const matchesStatus = (entry: EntryInput, status: EntryFilter["status"]) =>
  !status || (status === "done" ? !isDraft(entry) : status === "drafts" ? isDraft(entry) : isRequested(entry));

/**
 * The entries that match a search in either language, of one kind or of all. Exact matches go first, then the ones that start with the search,
 * then the rest; alphabetical within each group. Without a search, the whole list in alphabetical order.
 */
export function filterEntries<T extends EntryInput>(entries: T[], { query = "", kind = "", status = "" }: EntryFilter): T[] {
  const key = searchKey(query);
  const ofKind = entries.filter(entry => (!kind || entry.kind === kind) && matchesStatus(entry, status));
  if (!key) return [...ofKind].sort(byWord);
  const rank = (entry: T) => {
    const word = searchKey(entry.word);
    const meaning = searchKey(entry.meaning);
    if (word === key || meaning === key) return 0;
    if (word.startsWith(key) || meaning.startsWith(key)) return 1;
    if (word.includes(key) || meaning.includes(key)) return 2;
    return 3;
  };
  return ofKind.map(entry => ({ entry, rank: rank(entry) })).filter(item => item.rank < 3)
    .sort((a, b) => a.rank - b.rank || byWord(a.entry, b.entry)).map(item => item.entry);
}

/** How many entries there are of each kind. */
export function kindCounts(entries: { kind: WordKind }[]): Record<WordKind, number> {
  const counts = Object.fromEntries(wordKindIds.map(kind => [kind, 0])) as Record<WordKind, number>;
  for (const entry of entries) counts[entry.kind] += 1;
  return counts;
}

/** An entry read back from the server or the base: anything malformed is dropped rather than shown. */
export function cleanEntry(value: unknown): Entry | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  if (!isEntryId(raw.id) || !isWordKind(raw.kind) || typeof raw.word !== "string" || typeof raw.meaning !== "string") return null;
  return { id: raw.id, word: raw.word, meaning: raw.meaning, kind: raw.kind, note: typeof raw.note === "string" ? raw.note : "", revision: Number(raw.revision) || 1 };
}
export const cleanEntries = (value: unknown): Entry[] => (Array.isArray(value) ? value : []).map(cleanEntry).filter((entry): entry is Entry => entry !== null);
