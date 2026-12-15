"use client";

import { BookA, Languages, Search, type LucideIcon } from "lucide-react";
import { useDeferredValue, useRef, useState, type KeyboardEvent } from "react";
import { filterEntries, kindCounts, wordKindLabel, wordKinds, type EntryInput, type WordKind } from "../domain/entry";
import { frosted, glass, Translator } from "./translator";

/** What the public page gets of each entry. */
export type PublicEntry = EntryInput & { id: string };

type Tab = "translate" | "dictionary";
const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "translate", label: "Traducir", icon: Languages },
  { id: "dictionary", label: "Diccionario", icon: BookA },
];

function initialOf(word: string) {
  const [first = ""] = word.trim().toLocaleUpperCase("es").normalize("NFC");
  return first === "Ñ" ? first : first.normalize("NFD").replace(/\p{Mark}/gu, "");
}

const step = 60;
const chip = `inline-flex min-h-10 shrink-0 cursor-pointer snap-start items-center gap-1.5 rounded-full whitespace-nowrap ${frosted} px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface/90 has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus`;
/** A thick light outline around each letter (2px on every side plus a soft glow), so text with no box behind it reads over any part of the site's picture. */
const outlined = "[text-shadow:-2px_-2px_0_var(--color-surface),0_-2px_0_var(--color-surface),2px_-2px_0_var(--color-surface),-2px_0_0_var(--color-surface),2px_0_0_var(--color-surface),-2px_2px_0_var(--color-surface),0_2px_0_var(--color-surface),2px_2px_0_var(--color-surface),-1px_-1px_0_var(--color-surface),1px_-1px_0_var(--color-surface),-1px_1px_0_var(--color-surface),1px_1px_0_var(--color-surface),0_0_10px_var(--color-surface)]";
/**
 * The yhwhnez word as a poster caption: white, tall and condensed, with a thick black outline (the stroke is drawn under the fill, so the
 * letters keep their full shape) and a hard shadow below, so it reads over any part of the picture.
 */
const posterWord = "font-(family-name:--font-dictionary-word) text-3xl leading-tight font-bold tracking-wide text-white [-webkit-text-stroke:6px_#000] [paint-order:stroke_fill] [text-shadow:3px_3px_0_#000,0_0_10px_rgb(0_0_0/0.6)]";

/** The dictionary tab: one big search in either language, the kinds as chips, and the words a batch at a time. */
function Dictionary({ entries }: { entries: PublicEntry[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<WordKind | "">("");
  const [limit, setLimit] = useState(step);
  const deferred = useDeferredValue(query);
  const [letter, setLetter] = useState("");
  const letters = [...new Set(entries.map(entry => initialOf(entry.word)))].filter(Boolean).sort((a, b) => a.localeCompare(b, "es"));
  const matches = filterEntries(entries, { query: deferred, kind });
  const rows = letter ? matches.filter(entry => initialOf(entry.word) === letter) : matches;
  const counts = kindCounts(entries);
  const kinds = wordKinds.filter(item => counts[item.id] > 0);
  const change = (next: () => void) => { next(); setLimit(step); };

  return <section className="grid grid-cols-1 gap-4" aria-label="Diccionario">
    {letters.length > 0 && <div role="group" aria-label="Índice alfabético del diccionario" className="flex flex-wrap gap-1.5">
      {["", ...letters].map(value => <button key={value} type="button" aria-pressed={letter === value} onClick={() => change(() => setLetter(value))}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm font-semibold text-ink ${frosted} hover:bg-surface/90 aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-text`}>
        {value || "Todas"}
      </button>)}
    </div>}
    <label className="relative block">
      <span className="sr-only">Buscar una palabra en yhwhnez o en español</span>
      <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
      <input type="search" value={query} onChange={event => change(() => setQuery(event.target.value))} placeholder="Buscar en yhwhnez o en español"
        autoComplete="off" spellCheck={false}
        className={`min-h-14 w-full rounded-full ${frosted} pr-5 pl-12 text-lg text-ink outline-none placeholder:text-muted focus:border-accent`} />
    </label>
    {/* min-w-0: a fieldset is at least as wide as its content by default, so the sliding row below would widen the whole page. */}
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">Tipo de palabra</legend>
      {/* One row that slides sideways instead of wrapping. It runs to the screen's edges on a phone (the same on both sides), its scrollbar
          hidden; the fade at the right says there is more. The vertical padding keeps the focus ring from being clipped. `relative` keeps the
          chips' hidden radios (sr-only, absolute) inside this row: without it they sit on the page and widen it. */}
      <div className="relative -mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] mask-r-from-[calc(100%-2.5rem)] sm:-mx-6 sm:scroll-px-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
        <label className={chip}><input type="radio" name="kind" className="sr-only" checked={kind === ""} onChange={() => change(() => setKind(""))} />Todas</label>
        {kinds.map(item => <label key={item.id} className={chip}>
          <input type="radio" name="kind" className="sr-only" checked={kind === item.id} onChange={() => change(() => setKind(item.id))} />
          {item.plural} <span className="text-muted tabular-nums">{counts[item.id]}</span>
        </label>)}
      </div>
    </fieldset>
    <p className={`m-0 text-sm text-ink ${glass}`} aria-live="polite">{rows.length === 1 ? "Una palabra" : `${rows.length} palabras`}</p>
    {rows.length === 0
      ? <p className={`m-0 text-ink ${glass}`}>No encontramos esa palabra. Probá con otra o con otro tipo.</p>
      : <ul className={`m-0 list-none divide-y divide-white/60 overflow-hidden rounded-card border border-white/60 p-0 ${outlined}`}>
        {rows.slice(0, limit).map(entry => <li key={entry.id} className="grid gap-1 px-5 py-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-baseline sm:gap-6 sm:py-5">
          <strong lang="und" className={posterWord}>{entry.word}</strong>
          <span className="grid gap-0.5">
            <span className="text-lg font-bold tracking-wide text-ink">{entry.meaning}</span>
            {entry.note && <span className="font-semibold tracking-wide text-ink">{entry.note}</span>}
          </span>
          <span className="text-sm font-bold tracking-wider text-ink uppercase">{wordKindLabel(entry.kind)}</span>
        </li>)}
      </ul>}
    {rows.length > limit && <div className="flex justify-center"><button type="button" onClick={() => setLimit(value => value + step)}
      className={`inline-flex min-h-11 items-center rounded-full ${frosted} px-5 font-medium text-ink hover:bg-surface/90`}>Mostrar más</button></div>}
  </section>;
}

/**
 * The public home, as clean as the usual online translators: two tabs, «Traducir» and «Diccionario». Both work over the whole list, which comes
 * with the page (they run in the browser, so they cost no server time).
 */
export function DictionaryHome({ siteId, entries }: { siteId: string; entries: PublicEntry[] }) {
  const [tab, setTab] = useState<Tab>("translate");
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  // Arrow keys move between the tabs, as in any tab list.
  const onKey = (event: KeyboardEvent, at: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const next = (at + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setTab(tabs[next].id);
    buttons.current[next]?.focus();
  };

  return <div className="mx-auto grid w-full max-w-6xl grid-cols-1 content-start gap-5 px-4 pt-4 pb-12 sm:px-6">
    <div role="tablist" aria-label="Qué querés hacer" className="flex gap-2">
      {tabs.map(({ id, label, icon: Icon }, n) => <button key={id} ref={element => { buttons.current[n] = element; }} type="button" role="tab" id={`tab-${id}`}
        aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => onKey(event, n)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/60 bg-surface/70 px-4 font-medium text-ink shadow-sm backdrop-blur-md transition-[background-color,border-color,transform] duration-150 hover:bg-surface/90 active:scale-[0.98] motion-reduce:active:scale-100 aria-selected:border-accent aria-selected:bg-accent-soft aria-selected:text-accent-text">
        <Icon size={18} aria-hidden="true" />{label}
      </button>)}
    </div>
    {entries.length === 0 && <p className={`m-0 rounded-card ${frosted} px-5 py-4 text-ink`}>Estamos cargando el diccionario. Pronto vas a poder traducir y buscar palabras.</p>}
    <div role="tabpanel" id="panel-translate" aria-labelledby="tab-translate" hidden={tab !== "translate"}><Translator siteId={siteId} entries={entries} /></div>
    <div role="tabpanel" id="panel-dictionary" aria-labelledby="tab-dictionary" hidden={tab !== "dictionary"}><Dictionary entries={entries} /></div>
  </div>;
}
