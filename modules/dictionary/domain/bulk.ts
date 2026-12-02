// Bulk upload of words (phase I1, step 5 of docs/ROADMAP.md): a CSV file or a block pasted from a spreadsheet becomes a plan — what is new, what
// changes, what is already there and what has errors — that the person reviews before saving. Pure: the panel shows the plan, and the server
// builds it again over what is stored before it writes anything.
import { cleanEntryInput, DictionaryValidationError, isDraft, searchKey, wordKinds, type Entry, type EntryInput, type WordKind } from "./entry.ts";

/** At most this many rows per upload: enough for a book's chapter, small enough for one request. */
export const maxImportRows = 5000;

type Cell = string;
/** A row of the file with its line number, counted as a spreadsheet shows it (the header is line 1). */
export type RawRow = { line: number; cells: Cell[] };

/**
 * Cuts delimited text into rows. Tabs come from a spreadsheet paste; otherwise the delimiter is the one the first line uses most (semicolon,
 * which Spanish Excel writes, or comma). Quotes follow CSV: a quoted cell may hold the delimiter, line breaks and doubled quotes.
 */
export function parseDelimited(text: string): RawRow[] {
  const source = text.replace(/^\uFEFF/, "");
  const first = source.split(/\r?\n/, 1)[0] ?? "";
  const count = (char: string) => first.split(char).length - 1;
  const delimiter = count("\t") > 0 ? "\t" : count(";") >= count(",") && count(";") > 0 ? ";" : ",";
  const rows: RawRow[] = [];
  let row: Cell[] = [], cell = "", quoted = false, line = 1, start = 1;
  const end = () => {
    row.push(cell);
    if (row.some(value => value.trim())) rows.push({ line: start, cells: row });
    row = []; cell = "";
  };
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else { if (char === "\n") line += 1; cell += char; }
    } else if (char === '"' && cell.trim() === "") { cell = ""; quoted = true; }
    else if (char === delimiter) { row.push(cell); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      end();
      line += 1; start = line;
    } else cell += char;
  }
  end();
  return rows;
}

type Column = keyof EntryInput;
const headerNames: Record<string, Column> = {
  palabra: "word", yhwhnez: "word", "palabra en yhwhnez": "word", word: "word",
  significado: "meaning", espanol: "meaning", "significado en espanol": "meaning", traduccion: "meaning", meaning: "meaning",
  tipo: "kind", "tipo de palabra": "kind", categoria: "kind", kind: "kind",
  nota: "note", notas: "note", ejemplo: "note", observaciones: "note", note: "note",
};
/** The order of the columns when the file has no header. */
export const defaultColumns: Column[] = ["word", "meaning", "kind", "note"];

/** The columns a header row names, or null when the first row is data. A header needs at least the word and the meaning. */
export function columnsOf(cells: Cell[]): (Column | null)[] | null {
  const columns = cells.map(cell => headerNames[searchKey(cell)] ?? null);
  return columns.includes("word") && columns.includes("meaning") ? columns : null;
}

const kindNames = new Map<string, WordKind>();
for (const kind of wordKinds) for (const name of [kind.id, kind.label, kind.plural]) kindNames.set(searchKey(name), kind.id);
const abbreviations: Record<string, WordKind> = {
  s: "sustantivo", sust: "sustantivo", sus: "sustantivo", n: "sustantivo", nombre: "sustantivo",
  v: "verbo", vb: "verbo", adj: "adjetivo", adv: "adverbio", pron: "pronombre", prep: "preposicion",
  conj: "conjuncion", art: "articulo", interj: "interjeccion", int: "interjeccion", num: "numero", loc: "frase", expresion: "frase",
};
for (const [name, kind] of Object.entries(abbreviations)) kindNames.set(name, kind);

/** A kind as people write it: its name in singular or plural, with or without accents, or a usual abbreviation ("sust.", "v.", "adj."). */
export function parseKind(text: string): WordKind | null {
  const key = searchKey(text).replace(/\.$/, "").trim();
  return kindNames.get(key) ?? null;
}

/** What a row will do once confirmed. */
export type PlanRow =
  | { line: number; status: "new"; input: EntryInput }
  /** Same word and meaning as a stored entry with another kind or note, or the word of a draft with that meaning: it updates that entry. */
  | { line: number; status: "change"; input: EntryInput; existing: Entry }
  /** Already stored as it is: nothing to do. */
  | { line: number; status: "same"; input: EntryInput; existing: Entry }
  | { line: number; status: "error"; message: string; cells: Cell[] };

/** Word and meaning without case or accents: the same pair the base refuses twice (its unique index uses lower case). */
const pairKey = (entry: { word: string; meaning: string }) => `${entry.word.toLowerCase()}\u0000${entry.meaning.toLowerCase()}`;

export type ImportPlan = { rows: PlanRow[]; header: boolean; tooMany: boolean };

/**
 * The plan of some rows over the stored entries. An empty kind keeps the stored kind of an existing entry (and is an error in a new one); an
 * empty note never erases a stored note.
 */
function planRows(data: RawRow[], order: (Column | null)[], existing: Entry[]): PlanRow[] {
  const stored = new Map(existing.map(entry => [pairKey(entry), entry]));
  // A row with a word fills the draft with its meaning (one waiting for its word), instead of adding the word beside it.
  const drafts = new Map(existing.filter(isDraft).map(entry => [entry.meaning.toLowerCase(), entry]));
  const seen = new Map<string, number>();
  // Drafts already filled by an earlier row: a second word for the same meaning is a new entry.
  const filled = new Set<string>();
  return data.slice(0, maxImportRows).map(({ line, cells }): PlanRow => {
    const value = (column: Column) => { const at = order.indexOf(column); return at === -1 ? "" : (cells[at] ?? "").trim(); };
    const kindText = value("kind");
    const kind = kindText ? parseKind(kindText) : null;
    if (kindText && !kind) return { line, status: "error", message: `No conocemos el tipo «${kindText}».`, cells };
    const probe = { word: value("word").replace(/\s+/g, " "), meaning: value("meaning").replace(/\s+/g, " ") };
    const draft = probe.word ? drafts.get(probe.meaning.toLowerCase()) : undefined;
    const match = stored.get(pairKey(probe)) ?? (draft && !filled.has(draft.id) ? draft : undefined);
    let input: EntryInput;
    try {
      input = cleanEntryInput({ word: probe.word, meaning: probe.meaning, kind: kind ?? match?.kind, note: value("note") || match?.note || "" });
    } catch (error) {
      if (error instanceof DictionaryValidationError) return { line, status: "error", message: error.message, cells };
      throw error;
    }
    const key = pairKey(input);
    const earlier = seen.get(key);
    if (earlier !== undefined) return { line, status: "error", message: `Repite la palabra y el significado de la fila ${earlier}.`, cells };
    seen.set(key, line);
    if (!match) return { line, status: "new", input };
    if (match === draft) filled.add(draft.id);
    return match.word.toLowerCase() === input.word.toLowerCase() && match.kind === input.kind && match.note === input.note ? { line, status: "same", input, existing: match } : { line, status: "change", input, existing: match };
  });
}

/** The plan of a file or a paste: a first row naming the columns is read as the header; without one, the columns go in the default order. */
export function planImport(text: string, existing: Entry[]): ImportPlan {
  const raw = parseDelimited(text);
  const columns = raw.length ? columnsOf(raw[0].cells) : null;
  const data = columns ? raw.slice(1) : raw;
  return { rows: planRows(data, columns ?? defaultColumns, existing), header: Boolean(columns), tooMany: data.length > maxImportRows };
}

/** The same plan over the rows the panel sends (see rowsToSend), as data and never as text, so no word is taken for a header. */
export function planSent(value: unknown, existing: Entry[]): PlanRow[] {
  if (!Array.isArray(value)) throw new DictionaryValidationError("No llegaron palabras para cargar.");
  if (value.length > maxImportRows) throw new DictionaryValidationError(`Se pueden cargar hasta ${maxImportRows} palabras por vez.`);
  const text = (field: unknown) => typeof field === "string" ? field : "";
  const data = value.map((row, n) => {
    const raw = (row ?? {}) as Record<string, unknown>;
    return { line: n + 1, cells: [text(raw.word), text(raw.meaning), text(raw.kind), text(raw.note)] };
  });
  return planRows(data, defaultColumns, existing);
}

export type PlanCounts = Record<PlanRow["status"], number>;
export function planCounts(plan: ImportPlan): PlanCounts {
  const counts: PlanCounts = { new: 0, change: 0, same: 0, error: 0 };
  for (const row of plan.rows) counts[row.status] += 1;
  return counts;
}

/** The rows the server receives: only what will be written, as the person sees them. The server checks and plans them again. */
export const rowsToSend = (plan: ImportPlan): EntryInput[] =>
  plan.rows.flatMap(row => row.status === "new" || row.status === "change" ? [row.input] : []);

/** A template to fill in a spreadsheet: semicolons and a BOM, which is what Spanish Excel opens correctly. */
export const importTemplate = "\uFEFFpalabra;significado;tipo;nota\n";
