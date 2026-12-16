"use client";

import Link from "next/link";
import { ChevronLeft, Maximize2, MicVocal, Pause, Play } from "lucide-react";
import { useState } from "react";
import { formatDuration } from "../../domain/catalog";
import { albumOrder, relatedTracks } from "../../domain/player";
import { LyricLines, useActiveLine, useParsed } from "./lyrics";
import { Cover, DownloadButton, HeartButton, TrackRow } from "./pieces";
import { usePlayer } from "./player";

/** Bento boxes on a computer; on a phone the content runs edge to edge as before. */
export const panel = "lg:rounded-[1.25rem] lg:bg-surface lg:p-6";

/**
 * A song's own page: its cover and data, play and the heart, its lyrics (a few lines, the rest when asked; live while it plays) and songs like it.
 * The lyrics come with the page: they are public text, only the audio is guarded.
 */
export function SongScreen({ trackId, lyrics: text }: { trackId: string; lyrics: string }) {
  const { byId, catalog, current, status, playList, toggle, seek, setOpen, homeHref } = usePlayer();
  const [expanded, setExpanded] = useState(false);
  const lyrics = useParsed(text);
  const track = byId.get(trackId);
  const isCurrent = current?.id === trackId;
  const active = useActiveLine(lyrics, isCurrent);
  if (!track) return null;
  const playing = isCurrent && (status === "playing" || status === "loading");
  const album = albumOrder(catalog.tracks);
  const related = relatedTracks(track, catalog.tracks, 6);
  const others = related.length ? related : album.filter(item => item.id !== track.id).slice(0, 6);
  const categories = catalog.categories.filter(category => track.categoryIds.includes(category.id));
  const hasLyrics = Boolean(lyrics?.lines.some(line => line.text));
  const showLyrics = () => {
    setExpanded(true);
    document.getElementById("letra")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  return <div className="grid w-full grid-cols-1 gap-3 lg:grid-cols-12 max-lg:mx-auto max-lg:max-w-6xl max-lg:gap-6 max-lg:px-4 max-lg:pt-4 max-lg:pb-10 sm:max-lg:px-6">
    <nav aria-label="Volver" className="lg:col-span-12">
      <Link href={homeHref} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-muted no-underline hover:text-ink">
        <ChevronLeft size={18} aria-hidden="true" />Inicio
      </Link>
    </nav>
    <section className={`grid grid-cols-1 items-end gap-6 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:col-span-12 lg:bg-[linear-gradient(180deg,var(--color-accent-soft),var(--color-surface)_75%)] xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] ${panel}`}>
      <Cover src={track.cover} sizes="(min-width: 768px) 320px, 92vw" priority className="aspect-square w-full max-w-80 rounded-card shadow-[0_24px_64px_rgb(0_0_0/0.5)]" />
      <div className="grid grid-cols-1 gap-4 wrap-anywhere">
        <p className="m-0 text-sm font-semibold tracking-wide text-muted uppercase">Canción</p>
        <h1 className="m-0 font-display text-4xl font-bold tracking-tight text-balance md:text-5xl xl:text-6xl">{track.title}</h1>
        <p className="m-0 text-muted"><span className="font-semibold text-ink">{track.artist}</span>{track.album ? ` · ${track.album}` : ""} · {formatDuration(track.durationSeconds)}</p>
        {categories.length > 0 && <ul aria-label="Categorías" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {categories.map(category => <li key={category.id} className="max-w-full rounded-full bg-ink/10 px-3 py-1 text-sm font-semibold">{category.name}</li>)}
        </ul>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => (isCurrent ? toggle() : playList(album.map(item => item.id), track.id, track.album || track.title))}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 font-bold text-accent-ink transition-[background-color,scale] duration-150 hover:bg-accent-hover active:scale-95 motion-reduce:active:scale-100">
            {playing ? <Pause size={20} fill="currentColor" aria-hidden="true" /> : <Play size={20} fill="currentColor" aria-hidden="true" />}
            {playing ? "Pausar" : "Reproducir"}
          </button>
          <DownloadButton track={track} />
          <HeartButton track={track} className="ring-1 ring-line-strong" />
          {hasLyrics && <button type="button" onClick={showLyrics}
            className="inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-semibold text-ink ring-1 ring-line-strong transition-[background-color,scale] duration-150 hover:bg-ink/10 active:scale-95 motion-reduce:active:scale-100">
            <MicVocal size={18} aria-hidden="true" />Ver la letra
          </button>}
        </div>
      </div>
    </section>
    <section id="letra" aria-labelledby="letra-titulo" className={`grid grid-cols-1 scroll-mt-20 content-start gap-4 lg:col-span-7 ${panel}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="letra-titulo" className="m-0 text-xl font-bold tracking-tight sm:text-2xl">Letra</h2>
        {isCurrent && lyrics?.synced && <button type="button" onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted transition-colors hover:bg-ink/10 hover:text-ink">
          <Maximize2 size={16} aria-hidden="true" />Pantalla completa
        </button>}
      </div>
      {!hasLyrics || !lyrics
        ? <p className="m-0 text-muted">Esta canción todavía no tiene letra.</p>
        : <>
          <div id="letra-lineas" className={expanded ? "" : "max-h-72 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"}>
            <LyricLines lyrics={lyrics} active={active} size="md" tone="dark" onSeek={isCurrent ? seek : undefined} />
          </div>
          <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls="letra-lineas"
            className="justify-self-start rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-bg transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 motion-reduce:active:scale-100">
            {expanded ? "Mostrar menos" : "Mostrar toda la letra"}
          </button>
        </>}
    </section>
    {others.length > 0 && <section aria-labelledby="otras-titulo" className={`grid grid-cols-1 content-start gap-3 lg:col-span-5 ${panel}`}>
      <h2 id="otras-titulo" className="m-0 text-xl font-bold tracking-tight sm:text-2xl">{related.length ? "Parecidas" : "Más canciones"}</h2>
      <ol className="m-0 grid list-none p-0">
        {others.map(item => <TrackRow key={item.id} track={item} list={others.map(other => other.id)} context={related.length ? `Parecidas a ${track.title}` : "Más canciones"} />)}
      </ol>
    </section>}
  </div>;
}
