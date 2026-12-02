// Words a visitor asks for from the translator (Spanish to yhwhnez): each one the dictionary lacks becomes a draft «Por traducir» in the panel.
// Pure: the API, the translator and the tests share it.
import type { EntryInput, WordKind } from "./entry.ts";
import { meaningKeys, normalizePhrase } from "./translate.ts";

/** At most this many words in one request: what a translated text usually lacks, far from a list someone pastes. */
export const maxReportWords = 10;
/** New requested words per site in an hour. A wall for a script that sends random words; real visitors stay far below it. */
export const maxReportsPerHour = 200;
/** The note a requested draft carries, so the panel tells it apart (and the hourly limit counts it). */
export const reportNote = "Pedida desde el traductor. Revisá el tipo.";

/** One Spanish word: letters (accents and ñ included), with an inner apostrophe or hyphen at most. No digits, spaces or symbols. */
const oneWord = /^\p{L}+(?:['-]\p{L}+)?$/u;

/** Checks what the browser sent: up to maxReportWords single words, lower case, without repeats. Throws a message for the person. */
export function cleanReport(value: unknown): string[] {
  const words = (value as { words?: unknown } | null)?.words;
  if (!Array.isArray(words) || words.length === 0) throw new Error("No llegaron palabras.");
  if (words.length > maxReportWords) throw new Error(`Se pueden pedir hasta ${maxReportWords} palabras por vez.`);
  const clean = words.map(word => (typeof word === "string" ? word.trim().toLocaleLowerCase("es") : ""));
  if (clean.some(word => !word || word.length > 40 || !oneWord.test(word))) throw new Error("Solo se pueden pedir palabras sueltas en español.");
  return [...new Set(clean)];
}

/** A first guess at the kind, for the panel to check: an infinitive is a verb, anything else a noun. */
export const guessKind = (word: string): WordKind => (/(ar|er|ir|ír)$/.test(word) && word.length > 3 ? "verbo" : "sustantivo");

/** The drafts to create: the words no stored entry (translated or draft) already means, as the translator looks them up. */
export function reportDrafts(words: string[], existing: Pick<EntryInput, "meaning">[]): EntryInput[] {
  const known = new Set(existing.flatMap(entry => meaningKeys(entry.meaning)));
  return words.filter(word => !known.has(normalizePhrase(word)))
    .map(word => ({ word: "", meaning: word, kind: guessKind(word), note: reportNote }));
}
