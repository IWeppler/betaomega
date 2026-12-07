"use client";

import { ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { PageHeader, useSite } from "@/platform/panel";
import { Button, Notice } from "./controls";
import { useMusic } from "./use-music";

const coming = [
  "El reproductor del sitio, que sigue sonando con la pantalla apagada.",
  "Favoritas e historial de escuchas con la cuenta de cada persona.",
  "Descargar canciones para escucharlas sin conexión.",
  "Letra sincronizada tipo karaoke.",
  "Escuchas por canción y por categoría.",
];

/** The summary page of a music site: how many songs there are, which ones wait for something, and what comes next. */
export function MusicSummary() {
  const site = useSite();
  const { catalog, error, load } = useMusic(site.id);
  const tracks = catalog?.tracks ?? [];
  const tiles = catalog ? [
    { label: "Publicadas", value: tracks.filter(track => track.published).length, href: "canciones" },
    { label: "Borradores", value: tracks.filter(track => !track.published && track.audioPath).length, href: "canciones" },
    { label: "Sin audio", value: tracks.filter(track => !track.audioPath).length, href: "canciones" },
    { label: "Categorías", value: catalog.categories.length, href: "categorias-musica" },
  ] : [];
  return <>
    <PageHeader title="Resumen" description="Música propia para escuchar." />
    <div className="grid gap-4">
      {site.inactive && <p className="m-0 rounded-card border border-line bg-surface p-4 text-ink">
        El sitio está apagado: lo administrás desde acá, pero el público no puede entrar. Se prende en <Link href={`/${site.id}/aplicaciones`} className="font-semibold text-ink underline underline-offset-4">Aplicaciones</Link>.
      </p>}
      {error && <div className="grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
      {!catalog && !error && <p className="m-0 text-muted" aria-busy="true">Cargando…</p>}
      {catalog && <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Canciones">
        {tiles.map(tile => <Link key={tile.label} href={`/${site.id}/${tile.href}`} className="grid gap-0.5 rounded-card border border-line bg-surface p-3 no-underline hover:bg-sunken">
          <span className="text-sm text-muted">{tile.label}</span>
          <strong className="text-2xl text-ink tabular-nums">{tile.value}</strong>
        </Link>)}
      </section>}
      <div className="flex flex-wrap gap-2">
        <Link href={`/${site.id}/canciones`} className="inline-flex min-h-control items-center gap-2 rounded-control bg-accent px-3.5 font-semibold text-accent-ink no-underline hover:bg-accent-hover"><Plus size={18} aria-hidden="true" />Cargar canciones</Link>
        {!site.inactive && <a href={site.url} target="_blank" rel="noreferrer" className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline hover:bg-sunken">Ver el sitio<ExternalLink size={16} aria-hidden="true" /></a>}
      </div>
      <section className="grid gap-2 rounded-card border border-line bg-surface p-4" aria-labelledby="music-next">
        <h2 id="music-next" className="m-0 text-lg font-semibold text-ink">Lo que viene</h2>
        <ul className="m-0 grid gap-1.5 pl-5 text-ink">{coming.map(text => <li key={text}>{text}</li>)}</ul>
      </section>
    </div>
  </>;
}
