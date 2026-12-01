"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, Copy, X } from "lucide-react";
import type { EntryInput } from "../domain/entry";
import { buildIndex, maxTranslateLength, missingWords, resultText, translate, type Direction, type Piece } from "../domain/translate";

const languages: Record<Direction, { from: string; to: string }> = {
  "es-yh": { from: "Español", to: "Yhwhnez" },
  "yh-es": { from: "Yhwhnez", to: "Español" },
};

const iconButton = "grid size-11 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-ink/6 hover:text-ink disabled:opacity-40";

/** What a found word says on hover and to screen readers: the other words with that meaning, or that it was found without its plural. */
function hint(piece: Extract<Piece, { kind: "match" }>, direction: Direction) {
  const others = piece.entries.slice(1).map(entry => direction === "es-yh" ? entry.word : entry.meaning);
  return [
    piece.approximate && "Aproximada: se encontró sin el plural.",
    others.length > 0 && `También: ${others.join(", ")}.`,
  ].filter(Boolean).join(" ");
}

function Result({ pieces, direction }: { pieces: Piece[]; direction: Direction }) {
  return <>{pieces.map((piece, n) => {
    if (piece.kind === "text") return <span key={n}>{piece.text}</span>;
    if (piece.kind === "missing") return <span key={n} className="text-muted underline decoration-wavy decoration-line-strong underline-offset-[6px]">{piece.source}<span className="sr-only"> (sin traducción)</span></span>;
    const note = hint(piece, direction);
    return <span key={n} title={note || undefined} className={note ? "underline decoration-dotted decoration-muted underline-offset-[6px]" : undefined}>
      {piece.target}{note && <span className="sr-only"> ({note})</span>}
    </span>;
  })}</>;
}

/**
 * The word-by-word translator, laid out like the usual online translators: the two languages on a bar with a swap button, the text on the left
 * and the result on the right (one under the other on a phone). It runs in the browser over the whole dictionary, which already came with the
 * page. A phrase loaded as one entry wins over its words; a word the dictionary lacks is left as it is, marked, and listed under the card.
 */
export function Translator({ entries }: { entries: EntryInput[] }) {
  const [direction, setDirection] = useState<Direction>("es-yh");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const deferred = useDeferredValue(text);
  const index = useMemo(() => buildIndex(entries, direction), [entries, direction]);
  const pieces = useMemo(() => translate(deferred, index), [deferred, index]);
  const missing = missingWords(pieces);
  const output = resultText(pieces);
  const { from, to } = languages[direction];
  const filled = deferred.trim().length > 0;

  const edit = (value: string) => { setText(value); setCopied(false); };
  const swap = () => {
    // The result becomes the text to translate back, so the person can check it.
    edit(output);
    setDirection(current => current === "es-yh" ? "yh-es" : "es-yh");
    input.current?.focus();
  };
  const clear = () => { edit(""); input.current?.focus(); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(output); setCopied(true); } catch { setCopied(false); }
  };

  return <section className="grid gap-3" aria-label="Traductor">
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-sm">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-line px-2 py-1.5">
        <span className="justify-self-center px-3 py-2 font-semibold text-accent-text" id="translator-from">{from}</span>
        <button type="button" onClick={swap} className={iconButton} aria-label={`Invertir: traducir de ${to} a ${from}`} title="Invertir idiomas">
          <ArrowLeftRight size={20} aria-hidden="true" />
        </button>
        <span className="justify-self-center px-3 py-2 font-semibold text-accent-text" id="translator-to">{to}</span>
      </div>
      <div className="grid md:grid-cols-2 md:divide-x md:divide-line">
        <div className="relative grid grid-rows-[1fr_auto] max-md:border-b max-md:border-line">
          <textarea ref={input} value={text} onChange={event => edit(event.target.value)} maxLength={maxTranslateLength} rows={5}
            aria-labelledby="translator-from" lang={direction === "es-yh" ? "es" : undefined} spellCheck={direction === "es-yh"}
            placeholder="Escribí acá"
            className="min-h-44 w-full resize-none border-0 bg-transparent py-5 pr-14 pl-5 text-xl leading-relaxed text-ink outline-none placeholder:text-muted md:min-h-64 md:text-2xl" />
          {text && <button type="button" onClick={clear} className={`${iconButton} absolute top-2.5 right-2.5`} aria-label="Borrar el texto"><X size={20} aria-hidden="true" /></button>}
          <span className="px-5 pb-3 text-right text-xs text-muted tabular-nums">{text.length} / {maxTranslateLength}</span>
        </div>
        <div className="grid grid-rows-[1fr_auto] bg-sunken">
          <output aria-labelledby="translator-to" aria-live="polite"
            className="block min-h-44 px-5 py-5 text-xl leading-relaxed break-words whitespace-pre-wrap text-ink md:min-h-64 md:text-2xl">
            {filled ? <Result pieces={pieces} direction={direction} /> : <span className="text-muted">Traducción</span>}
          </output>
          <div className="flex justify-end px-2.5 pb-2">
            <button type="button" onClick={() => void copy()} disabled={!filled} className={iconButton}
              aria-label={copied ? "Traducción copiada" : "Copiar la traducción"} title={copied ? "Copiada" : "Copiar"}>
              {copied ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
    {missing.length > 0 && <p className="m-0 px-1 text-sm text-muted">
      {missing.length === 1 ? "No está en el diccionario" : "No están en el diccionario"}: {missing.join(", ")}.
    </p>}
    <p className="m-0 px-1 text-sm text-muted">Traduce palabra por palabra, sin tener en cuenta la gramática.</p>
  </section>;
}
