"use client";

import { useState } from "react";
import { bySeverity, severities, severityInfo, type Severity } from "../domain/strategy";
import { StrategyCard, type StrategyCardData } from "./strategy-card";

/** The home page's grid with a filter by severity. The filter lives in the browser, so the page itself stays cached for everyone. */
export function StrategyBrowser({ strategies }: { strategies: StrategyCardData[] }) {
  const [severity, setSeverity] = useState<Severity | null>(null);
  const shown = bySeverity(strategies, severity);
  const options: { value: Severity | null; label: string; count: number }[] = [
    { value: null, label: "Todas", count: strategies.length },
    ...severities.map(value => ({ value, label: severityInfo[value].label, count: bySeverity(strategies, value).length })),
  ];
  return <div className="grid gap-6">
    <div role="group" aria-label="Filtrar por dificultad" className="flex flex-wrap gap-2">
      {options.map(option => <button key={option.label} type="button" aria-pressed={severity === option.value} onClick={() => setSeverity(option.value)}
        className="inline-flex min-h-control items-center gap-2 rounded-full border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg">
        {option.label}<span className="text-sm opacity-70 tabular-nums">{option.count}</span>
      </button>)}
    </div>
    {shown.length
      ? <ul className="m-0 grid list-none gap-x-6 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((strategy, n) => <li key={strategy.id}><StrategyCard strategy={strategy} priority={n < 3} /></li>)}
      </ul>
      : <p className="m-0 text-muted">No hay estrategias de dificultad {severity ? severityInfo[severity].label.toLowerCase() : ""} por ahora.</p>}
  </div>;
}
