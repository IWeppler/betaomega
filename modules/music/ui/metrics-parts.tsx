"use client";

import { useState, type ReactNode } from "react";
import { EmptyState } from "@/platform/panel";
import { fillDays, type MetricsReport } from "../domain/metrics";
import { Card } from "./controls";

// The pieces of the music metrics screen: headline figures, the plays per day and the ranking tables.

export const number = (value: number) => value.toLocaleString("es-AR");
export const percent = (value: number | null) => (value === null ? "—" : `${value} %`);
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: "UTC" });

/** A headline number: the label above, the figure big, what it means below. */
export function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return <Card className="grid content-start gap-1">
    <h3 className="m-0 text-sm font-semibold text-muted">{label}</h3>
    <p className="m-0 text-3xl font-semibold text-ink tabular-nums">{value}</p>
    <p className="m-0 text-sm text-muted">{hint}</p>
  </Card>;
}

/**
 * Plays per day, one series: thin bars with rounded tops on a recessive baseline, 2px apart, the exact figures on hover or focus. The title names
 * the series, so there is no legend; the same figures are in a table for screen readers.
 */
export function DailyPlays({ report }: { report: MetricsReport }) {
  const rows = fillDays(report);
  const max = Math.max(1, ...rows.map(row => row.plays));
  const [active, setActive] = useState<number | null>(null);
  const shown = active === null ? null : rows[active];
  return <Card className="grid gap-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="m-0 text-base font-semibold text-ink">Escuchas por día</h3>
      <p className="m-0 min-h-6 text-sm text-muted" aria-live="polite">
        {shown ? `${dayLabel(shown.day)}: ${number(shown.plays)} escuchas de ${number(shown.listeners)} ${shown.listeners === 1 ? "persona" : "personas"}` : `Máximo: ${number(max)} en un día`}
      </p>
    </div>
    <div className="flex h-40 items-end gap-0.5 border-b border-line" aria-hidden="true" onMouseLeave={() => setActive(null)}>
      {rows.map((row, n) => <button key={row.day} type="button" tabIndex={-1} onMouseEnter={() => setActive(n)} onFocus={() => setActive(n)}
        className="flex h-full min-w-0 flex-1 items-end">
        {/* The height is the figure itself, so it is the one inline style: no class can carry a value that comes from the data. */}
        <span className={`block w-full rounded-t-sm transition-opacity ${active === null || active === n ? "opacity-100" : "opacity-40"} ${row.plays ? "bg-accent" : "bg-line"}`}
          style={{ height: row.plays ? `${Math.max(3, (row.plays / max) * 100)}%` : "2px" }} />
      </button>)}
    </div>
    <div className="flex justify-between text-sm text-muted" aria-hidden="true"><span>{dayLabel(rows[0].day)}</span><span>{dayLabel(rows.at(-1)!.day)}</span></div>
    <table className="sr-only">
      <caption>Escuchas y personas por día</caption>
      <thead><tr><th scope="col">Día</th><th scope="col">Escuchas</th><th scope="col">Personas</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.day}><th scope="row">{dayLabel(row.day)}</th><td>{row.plays}</td><td>{row.listeners}</td></tr>)}</tbody>
    </table>
  </Card>;
}

export type Column<Row> = { label: string; value: (row: Row) => string };

/** A ranking: the name (and a detail under it) on the left, figures on the right. Empty, it says when rows will appear. */
export function RankTable<Row extends { id: string; name: string; detail?: string }>({ title, hint, rows, columns, empty, limit = 20 }: {
  title: string; hint?: ReactNode; rows: Row[]; columns: Column<Row>[]; empty: { title: string; text: string }; limit?: number;
}) {
  return <Card className="grid content-start gap-3">
    <div className="grid gap-0.5">
      <h3 className="m-0 text-base font-semibold text-ink">{title}</h3>
      {hint && <p className="m-0 text-sm text-muted">{hint}</p>}
    </div>
    {rows.length === 0
      ? <EmptyState title={empty.title} text={empty.text} />
      : <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead><tr className="text-sm text-muted">
            <th scope="col" className="py-2 font-medium">Nombre</th>
            {columns.map(column => <th key={column.label} scope="col" className="py-2 pl-3 text-right font-medium whitespace-nowrap">{column.label}</th>)}
          </tr></thead>
          <tbody>{rows.slice(0, limit).map(row => <tr key={row.id} className="border-t border-line">
            <th scope="row" className="py-2 font-normal">
              <span className="block text-ink">{row.name}</span>
              {row.detail && <span className="block text-sm text-muted">{row.detail}</span>}
            </th>
            {columns.map(column => <td key={column.label} className="py-2 pl-3 text-right tabular-nums text-ink">{column.value(row)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
  </Card>;
}
