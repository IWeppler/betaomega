"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";
import { psalmOf, type Solution, type Strategy, type StrategySort, type StrategySortKey } from "../domain/strategy";
import { voteKinds, type VoteTotals } from "../domain/votes";
import { SeverityBadge } from "./severity-badge";

// The same table as the panel's other lists (Productos, Recetas: panel-table in panel.css), drawn with tokens because a module may not use the
// legacy classes. The sortable headers follow the recipes' metrics (aria-sort on the header, a button inside it).

const columns: { key: StrategySortKey; label: string; className?: string }[] = [
  { key: "name", label: "Nombre" },
  { key: "psalm", label: "Salmo", className: "w-24 text-right sm:w-32" },
  { key: "severity", label: "Dificultad", className: "w-28 sm:w-32" },
  { key: "published", label: "Estado", className: "w-12 sm:w-32" },
];

const cell = "h-11 px-3 align-middle";

function Header({ column, sort, onSort }: { column: (typeof columns)[number]; sort: StrategySort; onSort: (key: StrategySortKey) => void }) {
  const active = sort.key === column.key;
  const Arrow = sort.ascending ? ArrowUp : ArrowDown;
  return <th scope="col" aria-sort={active ? (sort.ascending ? "ascending" : "descending") : "none"}
    className={`sticky top-0 z-1 border-b border-line bg-surface px-3 py-2 text-xs font-medium text-muted ${column.className ?? ""}`}>
    <button type="button" onClick={() => onSort(column.key)} aria-pressed={active}
      className={`inline-flex min-h-8 items-center gap-1 rounded-control hover:text-ink ${active ? "text-ink underline underline-offset-4" : ""} ${column.key === "psalm" ? "flex-row-reverse" : ""}`}>
      {column.label}
      {active ? <Arrow size={14} aria-hidden="true" /> : <span className="w-3.5" aria-hidden="true" />}
    </button>
  </th>;
}

/**
 * The list of the panel: name, the psalms of its solutions, severity, state and, from `sm` up, the readers' votes («Me identifiqué» ·
 * «Identifiqué»; a dash when they could not be read). Each header but the votes sorts by it; pressing it again reverses the order.
 */
export function StrategyTable({ rows, sort, onSort, solutionsOf, votes, selected, onOpen }: {
  rows: Strategy[]; sort: StrategySort; onSort: (key: StrategySortKey) => void;
  solutionsOf: (strategy: Strategy) => Solution[]; votes: VoteTotals | null; selected?: string; onOpen: (strategy: Strategy) => void;
}) {
  return <table className="w-full table-fixed border-collapse text-left">
    <thead><tr>
      {columns.map(column => <Header key={column.key} column={column} sort={sort} onSort={onSort} />)}
      <th scope="col" title={voteKinds.map(kind => kind.label).join(" · ")} className="sticky top-0 z-1 w-28 border-b border-line bg-surface px-3 py-2 text-right text-xs font-medium text-muted max-sm:hidden">Votos</th>
    </tr></thead>
    <tbody>
      {rows.map(strategy => {
        const voices = solutionsOf(strategy);
        return <tr key={strategy.id} aria-selected={selected === strategy.id}
          className="border-line not-first:border-t hover:bg-sunken/60 aria-selected:bg-accent-soft">
          <th scope="row" className={`${cell} pl-1 font-medium`}>
            <button type="button" onClick={() => onOpen(strategy)} className="flex min-h-10 w-full items-center rounded-control px-2 text-left text-ink">
              <span className="truncate">{strategy.name}</span>
            </button>
          </th>
          <td className={`${cell} truncate text-right tabular-nums`}>
            {voices.length === 0
              ? <Muted label="Sin salmo">—</Muted>
              : voices.map((voice, n) => <span key={voice.id}>{n > 0 && ", "}
                <span title={voice.published ? voice.name : `${voice.name}: todavía en borrador en Yakuchil, el sitio no la enlaza.`}
                  className={voice.published ? "text-ink" : "text-muted"}>{psalmOf(voice) ?? voice.name}{!voice.published && <span className="sr-only"> (en borrador)</span>}</span>
              </span>)}
          </td>
          <td className={cell}><SeverityBadge severity={strategy.severity} /></td>
          <td className={cell}><State published={strategy.published} /></td>
          <td className={`${cell} text-right tabular-nums max-sm:hidden`}><Votes counts={votes ? votes[strategy.id] ?? { self: 0, other: 0 } : null} /></td>
        </tr>;
      })}
    </tbody>
  </table>;
}

/** «Me identifiqué» · «Identifiqué», with the words for screen readers and in the tooltip. */
function Votes({ counts }: { counts: { self: number; other: number } | null }) {
  if (!counts) return <Muted label="No se pudieron leer los votos">—</Muted>;
  const said = voteKinds.map(kind => `${kind.label}: ${counts[kind.id]}`).join(", ");
  return <span title={said} className="text-ink"><span aria-hidden="true">{counts.self} · {counts.other}</span><span className="sr-only">{said}</span></span>;
}

function Muted({ children, label }: { children: ReactNode; label: string }) {
  return <span className="text-muted" title={label}><span aria-hidden="true">{children}</span><span className="sr-only">{label}</span></span>;
}

/** Published or draft: a dot on a phone, the word beside it on wider screens, like the Productos list. */
function State({ published }: { published: boolean }) {
  return <span className="inline-flex items-center gap-2">
    <span role="img" aria-label={published ? "Publicada" : "Borrador"} className={`size-2.5 flex-none rounded-full ${published ? "bg-success" : "bg-warn-line"}`} />
    <span className="text-sm text-ink max-sm:hidden" aria-hidden="true">{published ? "Publicada" : "Borrador"}</span>
  </span>;
}
