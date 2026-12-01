// The word-by-word translator of a dictionary site: no AI, only the dictionary. Pure code: it runs in the visitor's browser, so translating costs
// no server time. Phase I1, step 3 (docs/ROADMAP.md).
import { byWord, searchKey, type EntryInput } from "./entry.ts";

/** Which way the text goes. Spanish to yhwhnez reads the meanings; yhwhnez to Spanish reads the words. */
export type Direction = "es-yh" | "yh-es";

/** One piece of the result, in the order of the text. */
export type Piece =
  /** Spaces and punctuation, copied as they are. */
  | { kind: "text"; text: string }
  /** One or more words of the text found in the dictionary. `approximate` when found only without its plural ending ("aguas" → "agua"). */
  | { kind: "match"; source: string; target: string; entries: EntryInput[]; approximate: boolean }
  /** A word the dictionary does not have. */
  | { kind: "missing"; source: string };

/** The longest phrase looked up, in words. Longer meanings are still found by the dictionary's search, not by the translator. */
export const maxPhraseWords = 6;
export const maxTranslateLength = 2000;

/**
 * The ways a meaning can be looked up. A meaning may hold several, separated by commas, semicolons or slashes ("caminar, andar"), and
 * explanations in brackets are left out ("sol (el astro)" is found as "sol").
 */
export function meaningKeys(meaning: string): string[] {
  const keys = meaning.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/[,;/]/).map(part => normalizePhrase(part)).filter(Boolean);
  return [...new Set(keys)];
}

/** Lower case, without accents or punctuation, with single spaces: the form every lookup compares. */
export const normalizePhrase = (text: string) => searchKey(text).replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim();

export type TranslationIndex = { direction: Direction; map: Map<string, EntryInput[]>; longest: number };

/** Every lookup key of the dictionary in one direction, with its entries in alphabetical order (the first one is the one used). */
export function buildIndex(entries: EntryInput[], direction: Direction): TranslationIndex {
  const map = new Map<string, EntryInput[]>();
  let longest = 1;
  for (const entry of [...entries].sort(byWord)) {
    const keys = direction === "es-yh" ? meaningKeys(entry.meaning) : [normalizePhrase(entry.word)].filter(Boolean);
    for (const key of keys) {
      const list = map.get(key) ?? [];
      if (!list.includes(entry)) list.push(entry);
      map.set(key, list);
      longest = Math.max(longest, Math.min(maxPhraseWords, key.split(" ").length));
    }
  }
  return { direction, map, longest };
}

type Segment = { text: string; word: boolean };

/** The text cut into words and what lies between them. Intl.Segmenter also cuts Chinese, which has no spaces. */
export function segment(text: string, locale = "es"): Segment[] {
  if (typeof Intl.Segmenter === "function") {
    return [...new Intl.Segmenter(locale, { granularity: "word" }).segment(text)].map(part => ({ text: part.segment, word: Boolean(part.isWordLike) }));
  }
  return text.split(/([\p{L}\p{N}'-]+)/u).filter(Boolean).map(part => ({ text: part, word: /[\p{L}\p{N}]/u.test(part) }));
}

/** Spanish plurals, for a word not found as it is: "aguas" → "agua", "canciones" → "cancion", "luces" → "luz". */
function singulars(key: string): string[] {
  const forms: string[] = [];
  if (key.endsWith("ces")) forms.push(`${key.slice(0, -3)}z`);
  if (key.endsWith("es")) forms.push(key.slice(0, -2));
  if (key.endsWith("s")) forms.push(key.slice(0, -1));
  return forms.filter(form => form.length > 1);
}

const targetOf = (entry: EntryInput, direction: Direction) => direction === "es-yh" ? entry.word : entry.meaning;

/**
 * Translates `text` word by word. At each word it tries the longest phrase of the dictionary first, up to `index.longest` words, so a phrase
 * loaded as one entry wins over its words one by one. Spaces and punctuation between words stay; a phrase may span spaces but not punctuation.
 */
export function translate(text: string, index: TranslationIndex, locale = "es"): Piece[] {
  const parts = segment(text.slice(0, maxTranslateLength), locale);
  const pieces: Piece[] = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i];
    if (!part.word) { pieces.push({ kind: "text", text: part.text }); i += 1; continue; }
    // The words that follow, joined only across plain spaces: [index of the last segment, key so far].
    const spans: { end: number; key: string }[] = [];
    let key = "";
    for (let j = i, words = 0; j < parts.length && words < index.longest; j += 1) {
      if (parts[j].word) {
        key = key ? `${key} ${normalizePhrase(parts[j].text)}` : normalizePhrase(parts[j].text);
        words += 1;
        spans.push({ end: j, key });
      } else if (!/^\s+$/.test(parts[j].text)) break;
    }
    const found = [...spans].reverse().find(span => index.map.has(span.key));
    if (found) {
      const entries = index.map.get(found.key)!;
      const source = parts.slice(i, found.end + 1).map(p => p.text).join("");
      pieces.push({ kind: "match", source, target: targetOf(entries[0], index.direction), entries, approximate: false });
      i = found.end + 1;
      continue;
    }
    const single = normalizePhrase(part.text);
    const near = index.direction === "es-yh" ? singulars(single).find(form => index.map.has(form)) : undefined;
    if (near) {
      const entries = index.map.get(near)!;
      pieces.push({ kind: "match", source: part.text, target: targetOf(entries[0], index.direction), entries, approximate: true });
    } else pieces.push({ kind: "missing", source: part.text });
    i += 1;
  }
  return pieces;
}

/** The result as plain text, to copy: each word found replaced, each missing word left as it was. */
export const resultText = (pieces: Piece[]) => pieces.map(piece => piece.kind === "match" ? piece.target : piece.kind === "missing" ? piece.source : piece.text).join("");

/** The words the dictionary lacks, once each, in the order they appear. */
export const missingWords = (pieces: Piece[]) => [...new Set(pieces.filter(piece => piece.kind === "missing").map(piece => piece.source.toLowerCase()))];
