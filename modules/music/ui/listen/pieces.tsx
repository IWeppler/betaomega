"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, Play, Share } from "lucide-react";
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

/**
 * Shares the song's page: the phone's own share sheet where there is one, else its address copied, with a message saying so.
 */
export function ShareButton({ track, className = "" }: { track: PublicTrack; className?: string }) {
  const { songHref, say } = usePlayer();
  const share = async () => {
    const url = new URL(songHref(track), window.location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: track.title, text: `${track.title} · ${track.artist}`, url }); return; } catch (error) {
        // Closing the sheet is a choice, not a failure.
        if ((error as Error).name === "AbortError") return;
      }
    }
    try { await navigator.clipboard.writeText(url); say("Copiamos el enlace de la canción."); } catch { say("No se pudo copiar el enlace."); }
  };
  return <button type="button" onClick={() => void share()} aria-label={`Compartir «${track.title}»`} title="Compartir"
    className={`grid size-11 shrink-0 place-items-center rounded-full text-muted transition-[color,scale] duration-150 hover:text-ink active:scale-90 motion-reduce:active:scale-100 ${className}`}>
    <Share size={20} aria-hidden="true" />
  </button>;
}

/** The title as a link to the song's page: its own hover (the accent and an underline), apart from the row's, which plays. */
function TitleLink({ track, playing }: { track: PublicTrack; playing: boolean }) {
  const { songHref } = usePlayer();
  return <Link href={songHref(track)} className={`relative z-10 w-fit max-w-full truncate font-semibold no-underline decoration-2 underline-offset-4 hover:text-accent-text hover:underline ${playing ? "text-accent-text" : "text-ink"}`}>
    {track.title}
  </Link>;
}

/**
 * One song in a list. The whole row plays the list from there (a button stretched under it); the title, above that button, opens the song's
 * page; the heart keeps it. `rank` numbers the most played.
 */
export function TrackRow({ track, list, context, rank }: { track: PublicTrack; list: readonly string[]; context: string; rank?: number }) {
  const { current, status, playList } = usePlayer();
  const playing = current?.id === track.id;
  return <li className="group relative flex min-h-16 items-center gap-3 rounded-field py-2 pr-1 pl-2 transition-colors duration-150 hover:bg-ink/5">
    <button type="button" onClick={() => playList(list, track.id, context)} aria-current={playing ? "true" : undefined}
      aria-label={playing && status === "playing" ? `Pausar «${track.title}»` : `Reproducir «${track.title}»`} className="absolute inset-0 rounded-field" />
    {rank !== undefined && <span className="pointer-events-none w-5 shrink-0 text-center text-sm font-semibold text-muted tabular-nums">{rank}</span>}
    <span className="pointer-events-none relative">
      <Cover src={track.cover} sizes="48px" className="size-12 rounded-lg" />
      <span className={`absolute inset-0 grid place-items-center rounded-lg bg-bg/60 transition-opacity ${playing ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
        {playing ? <Equalizer playing={status === "playing"} /> : <Play size={18} fill="currentColor" className="text-ink" aria-hidden="true" />}
      </span>
    </span>
    <span className="pointer-events-none grid min-w-0 grow [&>a]:pointer-events-auto">
      <TitleLink track={track} playing={playing} />
      <span className="truncate text-sm text-muted">{track.artist}</span>
    </span>
    <span className="pointer-events-none ml-auto pl-2 text-sm text-muted tabular-nums max-sm:hidden">{formatDuration(track.durationSeconds)}</span>
    <HeartButton track={track} className="relative z-10" />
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
