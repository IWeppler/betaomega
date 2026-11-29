"use client";

import { ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { PageHeader, useSite } from "@/platform/panel";
import { severities, severityInfo, solutionsOf } from "../domain/strategy";
import { Button, Notice } from "./controls";
import { useStrategies } from "./use-strategies";

/** The summary page of a strategy site: how many there are by severity, and what is left to check. */
export function StrategiesSummary() {
  const site = useSite();
  const { list, solutions, error, load } = useStrategies(site.id);
  const listHref = `/${site.id}/estrategias`;
  const published = list?.strategies.filter(s => s.published) ?? [];
  const drafts = (list?.strategies.length ?? 0) - published.length;
  // Published and linked to voices, but none of them is published in Yakuchil: the site shows it without those links. One with no link is fine.
  const orphans = solutions ? published.filter(s => s.solutions.length > 0 && !solutionsOf(s, solutions.solutions).some(v => v.published)).length : 0;
  const stats = [
    { label: "Publicadas", value: published.length, note: "Se ven en el sitio" },
    { label: "Borradores", value: drafts, note: "Solo en el panel" },
    ...severities.map(severity => ({ label: severityInfo[severity].label, value: published.filter(s => s.severity === severity).length, note: "Publicadas" })),
  ];
  const issues = [
    drafts > 0 && `${drafts === 1 ? "Una estrategia está" : `${drafts} estrategias están`} en borrador.`,
    orphans > 0 && `${orphans === 1 ? "Una estrategia publicada apunta" : `${orphans} estrategias publicadas apuntan`} solo a voces sagradas que no están publicadas: no muestran ese link.`,
  ].filter((issue): issue is string => Boolean(issue));
  return <>
    <PageHeader title="Resumen" description="Las estrategias del sitio y lo que conviene revisar." />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {!list && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {list && <div className="grid gap-4">
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Números de las estrategias">
        {stats.map(stat => <div key={stat.label} className="grid gap-0.5 rounded-card border border-line bg-surface p-3">
          <span className="text-sm text-muted">{stat.label}</span>
          <strong className="text-2xl text-ink tabular-nums">{stat.value}</strong>
          <small className="text-muted">{stat.note}</small>
        </div>)}
      </section>
      <div className="flex flex-wrap gap-2">
        <Link href={`${listHref}`} className="inline-flex min-h-control items-center gap-2 rounded-control bg-accent px-3.5 font-semibold text-accent-ink no-underline hover:bg-accent-hover"><Plus size={18} aria-hidden="true" />Cargar estrategias</Link>
        <a href={site.url} target="_blank" rel="noreferrer" className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline hover:bg-sunken">Ver el sitio<ExternalLink size={16} aria-hidden="true" /></a>
      </div>
      <section className="grid gap-2 rounded-card border border-line bg-surface p-4" aria-labelledby="strategy-issues">
        <h2 id="strategy-issues" className="m-0 text-lg font-semibold text-ink">Para revisar</h2>
        {issues.length
          ? <ul className="m-0 grid gap-1.5 pl-5 text-ink">{issues.map(text => <li key={text}>{text}</li>)}</ul>
          : <p className="m-0 text-muted">Todo en orden. No hay nada pendiente.</p>}
      </section>
    </div>}
  </>;
}
