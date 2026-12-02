"use client";

import { BookA, Languages, Search, type LucideIcon } from "lucide-react";
import { useDeferredValue, useRef, useState, type KeyboardEvent } from "react";
import { filterEntries, kindCounts, wordKindLabel, wordKinds, type EntryInput, type WordKind } from "../domain/entry";
import { glass, Translator } from "./translator";

/** What the public page gets of each entry. */
export type PublicEntry = EntryInput & { id: string };

type Tab = "translate" | "dictionary";
const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "translate", label: "Traducir", icon: Languages },
  { id: "dictionary", label: "Diccionario", icon: BookA },
];

const step = 60;
const chip = "inline-flex min-h-10 shrink-0 cursor-pointer snap-start items-center gap-1.5 rounded-full whitespace-nowrap border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-sunken has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus";

/** The dictionary tab: one big search in either language, the kinds as chips, and the words a batch at a time. */
function Dictionary({ entries }: { entries: PublicEntry[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<WordKind | "">("");
  const [limit, setLimit] = useState(step);
  const deferred = useDeferredValue(query);
  const rows = filterEntries(entries, { query: deferred, kind });
  const counts = kindCounts(entries);
  const kinds = wordKinds.filter(item => counts[item.id] > 0);
  const change = (next: () => void) => { next(); setLimit(step); };

  return <section className="grid grid-cols-1 gap-4" aria-label="Diccionario">
    <label className="relative block">
      <span className="sr-only">Buscar una palabra en yhwhnez o en español</span>
      <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
      <input type="search" value={query} onChange={event => change(() => setQuery(event.target.value))} placeholder="Buscar en yhwhnez o en español"
        autoComplete="off" spellCheck={false}
        className="min-h-14 w-full rounded-full border border-line bg-surface pr-5 pl-12 text-lg text-ink shadow-sm outline-none placeholder:text-muted focus:border-accent" />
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
      : <ul className="m-0 list-none divide-y divide-line overflow-hidden rounded-card border border-line bg-surface p-0 shadow-sm">
        {rows.slice(0, limit).map(entry => <li key={entry.id} className="grid gap-1 px-5 py-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-baseline sm:gap-6">
          <strong lang="und" className="text-lg font-semibold text-accent-text">{entry.word}</strong>
          <span className="grid gap-0.5">
            <span className="text-ink">{entry.meaning}</span>
            {entry.note && <span className="text-sm text-muted">{entry.note}</span>}
          </span>
          <span className="text-sm text-muted">{wordKindLabel(entry.kind)}</span>
        </li>)}
      </ul>}
    {rows.length > limit && <div className="flex justify-center"><button type="button" onClick={() => setLimit(value => value + step)}
      className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-5 font-medium text-ink hover:bg-sunken">Mostrar más</button></div>}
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
    {entries.length === 0 && <p className="m-0 rounded-card border border-line bg-surface px-5 py-4 text-ink">Estamos cargando el diccionario. Pronto vas a poder traducir y buscar palabras.</p>}
    <div role="tabpanel" id="panel-translate" aria-labelledby="tab-translate" hidden={tab !== "translate"}><Translator siteId={siteId} entries={entries} /></div>
    <div role="tabpanel" id="panel-dictionary" aria-labelledby="tab-dictionary" hidden={tab !== "dictionary"}><Dictionary entries={entries} /></div>
  </div>;
}
