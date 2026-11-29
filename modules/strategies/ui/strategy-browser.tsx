"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";
import { bySeverity, matchesQuery, severities, severityInfo, type Severity } from "../domain/strategy";
import { StrategyCard, type StrategyCardData } from "./strategy-card";

/**
 * The home page's grid with a search and a filter by severity. Both live in the browser, so the page itself stays cached for everyone. The
 * counts of the filter follow the search.
 */
export function StrategyBrowser({ strategies }: { strategies: StrategyCardData[] }) {
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<Severity | null>(null);
  const found = strategies.filter(s => matchesQuery(s.searchKey, query));
  const shown = bySeverity(found, severity);
  const options: { value: Severity | null; label: string; count: number }[] = [
    { value: null, label: "Todas", count: found.length },
    ...severities.map(value => ({ value, label: severityInfo[value].label, count: bySeverity(found, value).length })),
  ];
  return <div className="grid gap-6">
    <div className="grid gap-4">
      <search className="relative">
        <label htmlFor="strategy-search" className="sr-only">Buscar un enemigo</label>
        <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input id="strategy-search" type="search" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" placeholder="Buscar un enemigo"
          className="min-h-14 w-full border border-line-strong bg-surface py-2 pr-12 pl-12 text-ink placeholder:text-muted focus:border-accent-text [&::-webkit-search-cancel-button]:hidden" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Borrar la búsqueda"
          className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center text-muted hover:text-ink"><X size={18} aria-hidden="true" /></button>}
      </search>
      {/* On a phone the filters are one row that scrolls sideways to the screen's edges; from sm up they wrap, centred. */}
      <div role="group" aria-label="Filtrar por dificultad" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
        {options.map(option => <button key={option.label} type="button" aria-pressed={severity === option.value} onClick={() => setSeverity(option.value)}
          className="inline-flex min-h-control shrink-0 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg">
          {option.label}<span className="text-sm opacity-70 tabular-nums">{option.count}</span>
        </button>)}
      </div>
    </div>
    <p className="sr-only" aria-live="polite">{shown.length === 1 ? "1 enemigo" : `${shown.length} enemigos`}</p>
    {shown.length
      ? <ul className="m-0 grid list-none gap-x-6 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((strategy, n) => <li key={strategy.id}><StrategyCard strategy={strategy} priority={n < 3} /></li>)}
      </ul>
      : <div className="grid justify-items-start gap-3">
        <p className="m-0 text-muted">{query.trim() ? `Ningún enemigo coincide con «${query.trim()}»${severity ? ` en dificultad ${severityInfo[severity].label.toLowerCase()}` : ""}.` : `No hay enemigos de dificultad ${severity ? severityInfo[severity].label.toLowerCase() : ""}.`}</p>
        {(query || severity) && <button type="button" onClick={() => { setQuery(""); setSeverity(null); }} className="min-h-control font-semibold text-ink underline underline-offset-4">Ver todas</button>}
      </div>}
  </div>;
}
