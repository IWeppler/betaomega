"use client";

import { ExternalLink, Plus, Upload } from "lucide-react";
import Link from "next/link";
import { PageHeader, useSite } from "@/platform/panel";
import { isDraft, isRequested, kindCounts, wordKinds } from "../domain/entry";
import { Button, Notice } from "./controls";
import { useDictionary } from "./use-dictionary";

const coming = [
  "Los significados en inglés, portugués, alemán, francés y chino, traducidos una vez al cargar cada palabra.",
];

/** The summary page of a dictionary site: how many words there are of each kind, and what comes next. */
export function DictionarySummary() {
  const site = useSite();
  const { entries, error, load } = useDictionary(site.id);
  // The counts are of the words the public sees; drafts are counted apart.
  const done = entries?.filter(entry => !isDraft(entry));
  const drafts = entries ? entries.length - (done?.length ?? 0) : 0;
  const counts = done ? kindCounts(done) : null;
  const requested = entries?.filter(isRequested).length ?? 0;
  return <>
    <PageHeader title="Resumen" description="Traductor y diccionario de yhwhnez." />
    <div className="grid gap-4">
      {site.inactive && <p className="m-0 rounded-card border border-line bg-surface p-4 text-ink">
        El sitio está apagado: lo administrás desde acá, pero el público no puede entrar. Se prende en <Link href={`/${site.id}/aplicaciones`} className="font-semibold text-ink underline underline-offset-4">Aplicaciones</Link>.
      </p>}
      {error && <div className="grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
      {!entries && !error && <p className="m-0 text-muted" aria-busy="true">Cargando…</p>}
      {entries && counts && <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Palabras por tipo">
        <div className="grid gap-0.5 rounded-card border border-line bg-surface p-3">
          <span className="text-sm text-muted">En total</span>
          <strong className="text-2xl text-ink tabular-nums">{done?.length}</strong>
        </div>
        {drafts > 0 && <Link href={`/${site.id}/palabras`} className="grid gap-0.5 rounded-card border border-line bg-surface p-3 no-underline hover:bg-sunken">
          <span className="text-sm text-muted">Por traducir</span>
          <strong className="text-2xl text-ink tabular-nums">{drafts}</strong>
        </Link>}
        {requested > 0 && <Link href={`/${site.id}/palabras#pedidas`} className="grid gap-0.5 rounded-card border-2 border-accent bg-surface p-3 no-underline hover:bg-accent-soft">
          <span className="text-sm text-accent-text">Pedidas en el traductor</span>
          <strong className="text-2xl text-ink tabular-nums">{requested}</strong>
        </Link>}
        {wordKinds.filter(kind => counts[kind.id] > 0).map(kind => <div key={kind.id} className="grid gap-0.5 rounded-card border border-line bg-surface p-3">
          <span className="text-sm text-muted">{kind.plural}</span>
          <strong className="text-2xl text-ink tabular-nums">{counts[kind.id]}</strong>
        </div>)}
      </section>}
      <div className="flex flex-wrap gap-2">
        <Link href={`/${site.id}/palabras`} className="inline-flex min-h-control items-center gap-2 rounded-control bg-accent px-3.5 font-semibold text-accent-ink no-underline hover:bg-accent-hover"><Plus size={18} aria-hidden="true" />Cargar palabras</Link>
        <Link href={`/${site.id}/importar`} className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline hover:bg-sunken"><Upload size={18} aria-hidden="true" />Cargar varias desde un archivo</Link>
        {!site.inactive && <a href={site.url} target="_blank" rel="noreferrer" className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline hover:bg-sunken">Ver el sitio<ExternalLink size={16} aria-hidden="true" /></a>}
      </div>
      <section className="grid gap-2 rounded-card border border-line bg-surface p-4" aria-labelledby="dictionary-next">
        <h2 id="dictionary-next" className="m-0 text-lg font-semibold text-ink">Lo que viene</h2>
        <ul className="m-0 grid gap-1.5 pl-5 text-ink">{coming.map(text => <li key={text}>{text}</li>)}</ul>
      </section>
    </div>
  </>;
}
