// What the "Escuchar" button reads aloud on a strategy's page, with the browser's own voice (Web Speech API, SpeechSynthesis). Pure: the page
// gets the pieces already cut, and the component only queues them. Chrome stops a single utterance after about fifteen seconds, so the text goes
// in short pieces, cut at the end of a sentence whenever possible.

import type { Strategy } from "./strategy.ts";

/** The titles of the two solutions, the same on the page and read aloud, worded as the site's owner asked. */
export const solutionHeadings = {
  solutionText: "Solución para uno mismo (si yo poseo el enemigo estratégico)",
  witnessSolutionText: "Solución para cuando presencias esta conducta (cuando ves a otra persona que tiene otro enemigo estratégico)",
} as const;

const MAX_PIECE = 220;

/** Cuts a text into pieces of at most `max` characters: by sentence, then by comma, then by word. Never cuts a word unless it alone is longer. */
export function speechPieces(text: string, max = MAX_PIECE): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const sentences = flat.match(/[^.!?…]+(?:[.!?…]+|$)/g)?.map(s => s.trim()).filter(Boolean) ?? [flat];
  const pieces: string[] = [];
  let current = "";
  const push = (part: string) => {
    if (!current) current = part;
    else if (`${current} ${part}`.length <= max) current = `${current} ${part}`;
    else { pieces.push(current); current = part; }
  };
  for (const sentence of sentences) {
    if (sentence.length <= max) { push(sentence); continue; }
    // A long sentence: by commas, and a clause still too long, by words.
    for (const clause of sentence.split(/(?<=,)\s+/)) {
      if (clause.length <= max) { push(clause); continue; }
      for (const word of clause.split(" ")) {
        if (word.length > max) for (let at = 0; at < word.length; at += max) push(word.slice(at, at + max));
        else push(word);
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

/** A heading read as its own sentence, so the voice pauses after it. */
const sentence = (text: string) => (/[.!?…:]$/.test(text) ? text : `${text}.`);

/** Everything the page shows in words, in its order: name, description, examples and the two solutions. Empty parts are left out. */
export function strategySpeech(strategy: Pick<Strategy, "name" | "description" | "examples" | "solutionText" | "witnessSolutionText">): string[] {
  const parts: string[] = [sentence(strategy.name)];
  if (strategy.description.trim()) parts.push("Descripción.", strategy.description);
  if (strategy.examples.length) {
    parts.push("Ejemplos.");
    strategy.examples.forEach((example, n) => parts.push(`Ejemplo ${n + 1}. ${example}`));
  }
  for (const key of ["solutionText", "witnessSolutionText"] as const) {
    if (strategy[key].trim()) parts.push(sentence(solutionHeadings[key]), strategy[key]);
  }
  return parts.flatMap(part => speechPieces(part));
}

/** The voice to read with: Argentina's first, then any Latin American Spanish, then any Spanish. Null without a Spanish voice. */
export function pickSpanishVoice<V extends { lang: string; localService?: boolean }>(voices: readonly V[]): V | null {
  const lang = (voice: V) => voice.lang.replace("_", "-").toLowerCase();
  const order = ["es-ar", "es-419", "es-us", "es-mx", "es-cl", "es-uy", "es-co", "es-es", "es"];
  const ranked = voices.filter(voice => lang(voice).startsWith("es"))
    .sort((a, b) => {
      const rank = (voice: V) => { const at = order.findIndex(code => lang(voice) === code || lang(voice).startsWith(`${code}-`)); return at === -1 ? order.length : at; };
      return rank(a) - rank(b);
    });
  return ranked[0] ?? null;
}
