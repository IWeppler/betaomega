"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownToLine, Check, EllipsisVertical, Heart, LoaderCircle, Music2, Play, Share, X } from "lucide-react";
import { formatDuration } from "../../domain/catalog";
import type { PublicTrack } from "../../domain/player";
import { markBars } from "../logo-mark";
import { usePlayer } from "./player";

// The small pieces every list of songs shares: the cover, the bars of the song that plays, the heart, a row and a card.

/** A song's cover, or the site's bars on a wash of the accent when it has none. */
export function Cover({ src, sizes, className = "", priority = false }: { src: string; sizes: string; className?: string; priority?: boolean }) {
  return <span className={`relative block shrink-0 overflow-hidden bg-sunken ${className}`}>
    {src
      ? <Image src={src} alt="" fill sizes={sizes} unoptimized priority={priority} className="object-cover transition-[scale] duration-300 ease-out group-hover:scale-103 motion-reduce:transition-none" />
      : <span className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,var(--color-accent-wash),var(--color-sunken))]">
        <svg viewBox="0 0 48 48" className="size-1/2" aria-hidden="true">
          {markBars.map((height, n) => {
            const h = height * 36;
            return <rect key={n} x={8 + n * 9} y={(48 - h) / 2} width="5" height={h} rx="2.5" className="fill-accent opacity-80" />;
          })}
        </svg>
      </span>}
  </span>;
}

/** Three bars that move while the song plays and rest when it pauses (or under reduced motion). */
export function Equalizer({ playing, className = "" }: { playing: boolean; className?: string }) {
  return <span aria-hidden="true" className={`inline-flex h-3.5 items-end gap-0.5 ${className}`}>
    {[0, -0.35, -0.7].map(delay => <span key={delay} style={{ animationDelay: `${delay}s` }}
      className={`h-full w-1 origin-bottom rounded-full bg-accent ${playing ? "animate-[music-eq_0.9s_ease-in-out_infinite] motion-reduce:animate-none" : "scale-y-40"}`} />)}
  </span>;
}

/** Keeps or drops a favourite; without an account it leads to «Ingresar», which comes back here. */
export function HeartButton({ track, className = "" }: { track: PublicTrack; className?: string }) {
  const { isFavorite, toggleFavorite } = usePlayer();
  const on = isFavorite(track.id);
  return <button type="button" onClick={() => toggleFavorite(track.id)} aria-pressed={on} aria-label={on ? `Quitar «${track.title}» de favoritas` : `Guardar «${track.title}» en favoritas`}
    className={`grid size-11 shrink-0 place-items-center rounded-full transition-[color,scale] duration-150 hover:text-ink active:scale-90 motion-reduce:active:scale-100 ${on ? "text-accent-text" : "text-muted"} ${className}`}>
    <Heart size={20} aria-hidden="true" fill={on ? "currentColor" : "none"} />
  </button>;
}

function useDownloadAction(track: PublicTrack) {
  const { account, downloads, downloadBusy, offlineEnabled, download, removeDownload } = usePlayer();
  const saved = Boolean(downloads[track.id]);
  const busy = downloadBusy.includes(track.id);
  return {
    enabled: offlineEnabled,
    label: busy ? "Descargando" : saved ? "Quitar descarga" : "Descargar",
    Icon: busy ? LoaderCircle : saved ? Check : ArrowDownToLine,
    saved, busy,
    disabled: busy || (!saved && account.loading),
    run: () => saved ? removeDownload(track.id) : download([track]),
  };
}

export function DownloadButton({ track }: { track: PublicTrack }) {
  const { enabled, label, Icon, saved, busy, disabled, run } = useDownloadAction(track);
  if (!enabled) return null;
  return <button type="button" disabled={disabled} title={label}
    aria-label={saved ? `Quitar descarga de «${track.title}»` : `${label} «${track.title}»`} onClick={run}
    className={`relative z-10 grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/8 ${saved ? "text-accent-text" : "text-muted"}`}>
    <Icon size={20} aria-hidden="true" className={busy ? "motion-safe:animate-spin" : undefined} />
  </button>;
}

function useShareTrack(track: PublicTrack) {
  const { songHref, say } = usePlayer();
  return async () => {
    const url = new URL(songHref(track), window.location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: track.title, text: `${track.title} · ${track.artist}`, url }); return; } catch (error) {
        // Closing the sheet is a choice, not a failure.
        if ((error as Error).name === "AbortError") return;
      }
    }
    try { await navigator.clipboard.writeText(url); say("Copiamos el enlace de la canción."); } catch { say("No se pudo copiar el enlace."); }
  };
}

export function ShareButton({ track, className = "" }: { track: PublicTrack; className?: string }) {
  const share = useShareTrack(track);
  return <button type="button" onClick={() => void share()} aria-label={`Compartir «${track.title}»`} title="Compartir"
    className={`grid size-11 shrink-0 place-items-center rounded-full text-muted transition-[color,scale] duration-150 hover:text-ink active:scale-90 motion-reduce:active:scale-100 ${className}`}>
    <Share size={20} aria-hidden="true" />
  </button>;
}

/** The title as a link to the song's page: its own hover (the accent and an underline), apart from the row's, which plays. */
function TitleLink({ track, playing, className = "" }: { track: PublicTrack; playing: boolean; className?: string }) {
  const { songHref } = usePlayer();
  return <Link href={songHref(track)} className={`relative z-10 w-fit max-w-full truncate font-semibold no-underline decoration-2 underline-offset-4 hover:text-accent-text hover:underline ${playing ? "text-accent-text" : "text-ink"} ${className}`}>
    {track.title}
  </Link>;
}

function TrackActions({ track }: { track: PublicTrack }) {
  const { songHref, isFavorite, toggleFavorite } = usePlayer();
  const favorite = isFavorite(track.id);
  const download = useDownloadAction(track);
  const share = useShareTrack(track);
  const trigger = useRef<HTMLButtonElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const action = "flex min-h-12 w-full items-center gap-3 rounded-field px-3 py-2 text-left text-sm font-medium text-ink no-underline hover:bg-ink/8 disabled:opacity-60";

  return <Dialog.Root onOpenChange={open => {
    if (open) setContainer(trigger.current?.closest<HTMLElement>('[data-theme="musica"]') ?? null);
  }}>
    <Dialog.Trigger ref={trigger} type="button" aria-label={`Opciones de «${track.title}»`}
      className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/8 hover:text-ink lg:hidden">
      <EllipsisVertical size={20} aria-hidden="true" />
    </Dialog.Trigger>
    <Dialog.Portal container={container}>
      <Dialog.Overlay className="fixed inset-0 z-60 bg-bg/80" />
      <Dialog.Content aria-describedby={undefined}
        className="fixed inset-x-0 bottom-0 z-60 mx-auto max-h-[85dvh] max-w-lg overflow-y-auto overscroll-contain rounded-t-card border border-line bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lift">
        <div className="flex items-center gap-3 border-b border-line px-1 pb-3">
          <Cover src={track.cover} sizes="48px" className="size-12 rounded-field" />
          <div className="min-w-0 grow">
            <Dialog.Title className="m-0 wrap-anywhere text-base leading-snug font-semibold">{track.title}</Dialog.Title>
            <p className="m-0 truncate text-sm text-muted">{track.artist}</p>
          </div>
          <Dialog.Close type="button" aria-label="Cerrar opciones" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/8 hover:text-ink">
            <X size={20} aria-hidden="true" />
          </Dialog.Close>
        </div>
        <div className="grid py-2">
          <Dialog.Close asChild>
            <button type="button" className={action} onClick={() => toggleFavorite(track.id)}>
              <Heart size={20} aria-hidden="true" fill={favorite ? "currentColor" : "none"} className={favorite ? "text-accent-text" : "text-muted"} />
              {favorite ? "Quitar de favoritas" : "Guardar en favoritas"}
            </button>
          </Dialog.Close>
          {download.enabled && <Dialog.Close asChild>
            <button type="button" className={action} disabled={download.disabled} onClick={download.run}>
              <download.Icon size={20} aria-hidden="true" className={download.saved ? "text-accent-text" : "text-muted"} />
              {download.label}
            </button>
          </Dialog.Close>}
          <Dialog.Close asChild>
            <button type="button" className={action} onClick={() => void share()}>
              <Share size={20} aria-hidden="true" className="text-muted" /> Compartir
            </button>
          </Dialog.Close>
          <Dialog.Close asChild>
            <Link href={songHref(track)} prefetch={false} className={action}>
              <Music2 size={20} aria-hidden="true" className="text-muted" /> Ver canción
            </Link>
          </Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

/**
 * One song in a list. The whole row plays the list from there (a button stretched under it); the title, above that button, opens the song's
 * page; the heart keeps it. On mobile the options sheet contains the song link and actions.
 */
export function TrackRow({ track, list, context, rank }: { track: PublicTrack; list: readonly string[]; context: string; rank?: number }) {
  const { current, status, playList, downloads, downloadBusy } = usePlayer();
  const playing = current?.id === track.id;
  const saved = Boolean(downloads[track.id]);
  const busy = downloadBusy.includes(track.id);
  return <li className="group relative flex min-h-14 min-w-0 items-center gap-2 rounded-field py-1 transition-colors duration-150 hover:bg-ink/5 lg:min-h-16 lg:gap-3 lg:py-2 lg:pr-1 lg:pl-2">
    <button type="button" onClick={() => playList(list, track.id, context)} aria-current={playing ? "true" : undefined}
      aria-label={playing && status === "playing" ? `Pausar «${track.title}»` : `Reproducir «${track.title}»`} className="absolute inset-0 rounded-field" />
    {rank !== undefined && <span className="pointer-events-none hidden w-5 shrink-0 text-center lg:block text-sm font-semibold text-muted tabular-nums">{rank}</span>}
    <span className="pointer-events-none relative">
      <Cover src={track.cover} sizes="(min-width: 1024px) 48px, 40px" className="size-10 rounded-lg lg:size-12" />
      <span className={`absolute inset-0 grid place-items-center rounded-lg bg-bg/60 transition-opacity ${playing ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
        {playing ? <Equalizer playing={status === "playing"} /> : <Play size={18} fill="currentColor" className="text-ink" aria-hidden="true" />}
      </span>
    </span>
    <span className="pointer-events-none grid min-w-0 grow [&>a]:pointer-events-auto">
      <span className={`line-clamp-2 wrap-anywhere text-sm leading-tight font-semibold lg:hidden ${playing ? "text-accent-text" : "text-ink"}`}>{track.title}</span>
      <TitleLink track={track} playing={playing} className="max-lg:hidden" />
      <span className="flex min-w-0 items-center gap-1 text-xs leading-tight text-muted lg:text-sm">
        {busy && <LoaderCircle size={13} role="img" aria-label="Descargando" className="shrink-0 motion-safe:animate-spin lg:hidden" />}
        {saved && !busy && <Check size={13} role="img" aria-label="Descargada" className="shrink-0 text-accent-text lg:hidden" />}
        <span className="truncate">{track.artist}</span>
      </span>
    </span>
    <span className="pointer-events-none ml-auto hidden pl-2 text-sm text-muted tabular-nums lg:inline">{formatDuration(track.durationSeconds)}</span>
    <div className="relative z-10 hidden shrink-0 items-center gap-3 lg:flex">
      <DownloadButton track={track} />
      <HeartButton track={track} />
    </div>
    <TrackActions track={track} />
  </li>;
}

/** A song as a square card, for the rows of favourites and related songs: the card plays, the title opens the song's page. */
export function TrackCard({ track, list, context }: { track: PublicTrack; list: readonly string[]; context: string }) {
  const { current, status, playList } = usePlayer();
  const playing = current?.id === track.id;
  return <li className="group relative grid w-36 shrink-0 snap-start gap-2 transition-transform duration-200 ease-out hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 sm:w-44">
    <button type="button" onClick={() => playList(list, track.id, context)} aria-current={playing ? "true" : undefined}
      aria-label={playing && status === "playing" ? `Pausar «${track.title}»` : `Reproducir «${track.title}»`} className="absolute inset-0 rounded-card" />
    <span className="pointer-events-none relative">
      <Cover src={track.cover} sizes="(min-width: 640px) 176px, 144px" className="aspect-square w-full rounded-card" />
      <span aria-hidden="true" className={`absolute right-2 bottom-2 grid size-10 place-items-center rounded-full bg-accent text-accent-ink shadow-lg transition-[opacity,translate] duration-200 ${playing ? "opacity-100" : "translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"}`}>
        {playing ? <Equalizer playing={status === "playing"} className="[&>span]:bg-accent-ink" /> : <Play size={18} fill="currentColor" />}
      </span>
    </span>
    <span className="pointer-events-none grid min-w-0 px-0.5 [&>a]:pointer-events-auto">
      <TitleLink track={track} playing={playing} />
      <span className="truncate text-sm text-muted">{track.artist}</span>
    </span>
  </li>;
}

/** "1:05" from seconds, for the progress bars. */
export const clockText = (seconds: number) => formatDuration(Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0);
