"use client";

import Link from "next/link";
import { DemoBadge, LyricsToggle, PlayButton, ProgressBar, SkipButtons, TransportRow, VolumeControl } from "./controls";
import { Cover, HeartButton } from "./pieces";
import { useClock, usePlayer } from "./player";

/**
 * The song that plays, at the bottom of every page. Sticky, not fixed: it rides the bottom of the screen while there is page below and rests
 * after the footer at the end, so it never covers it. On a computer, a full-width bar (song, controls with the progress, lyrics and volume); on a
 * phone, a card that opens the full player.
 */
export function PlayerBar() {
  const { current, open, setOpen, notice, songHref } = usePlayer();
  return <>
    <p role="status" className={`pointer-events-none fixed inset-x-0 bottom-28 z-50 mx-auto m-0 w-fit max-w-[calc(100%-2rem)] rounded-field bg-ink px-4 py-2.5 text-center text-sm font-medium text-bg shadow-lg lg:bottom-24 ${notice ? "" : "sr-only"}`}>{notice}</p>
    {current && <div className="sticky bottom-0 z-40">
      <section aria-label="Reproductor" className="hidden h-22 grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-6 bg-bg px-4 lg:grid">
        <div className="flex min-w-0 items-center gap-3">
          <Link href={songHref(current)} tabIndex={-1} aria-hidden="true" className="group shrink-0 rounded-lg">
            <Cover src={current.cover} sizes="56px" className="size-14 rounded-lg" />
          </Link>
          <div className="grid min-w-0">
            <Link href={songHref(current)} className="truncate font-semibold text-ink no-underline decoration-2 underline-offset-4 hover:text-accent-text hover:underline">{current.title}</Link>
            <span className="flex min-w-0 items-center gap-2 text-sm text-muted"><span className="truncate">{current.artist}</span><DemoBadge /></span>
          </div>
          <HeartButton track={current} />
        </div>
        <div className="grid gap-0.5"><TransportRow compact /><ProgressBar inline /></div>
        <div className="flex items-center justify-end gap-1"><LyricsToggle /><VolumeControl /></div>
      </section>
      <div className="px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] lg:hidden">
        <section aria-label="Reproductor" className="relative flex items-center gap-1 overflow-hidden rounded-card bg-accent-soft p-2 pr-1.5 shadow-[0_-12px_40px_rgb(0_0_0/0.5)] ring-1 ring-line-strong/60">
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
            className="group flex min-h-12 min-w-0 grow items-center gap-3 rounded-field text-left">
            <Cover src={current.cover} sizes="48px" className="size-12 rounded-lg" />
            <span className="grid min-w-0">
              <span className="truncate font-semibold text-ink"><span className="sr-only">Abrir el reproductor: </span>{current.title}</span>
              <span className="flex min-w-0 items-center gap-2 text-sm text-muted"><span className="truncate">{current.artist}</span><DemoBadge /></span>
            </span>
          </button>
          <HeartButton track={current} />
          <span className="contents max-sm:[&>button:not(:nth-child(2))]:hidden"><SkipButtons><PlayButton size="sm" /></SkipButtons></span>
          <Progress />
        </section>
      </div>
    </div>}
  </>;
}

/** A thin line under the phone's card: how far the song went. Decorative; the full player has the real control. */
function Progress() {
  const { time, duration } = useClock();
  return <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-line-strong">
    <span className="block h-full origin-left bg-accent" style={{ transform: `scaleX(${duration ? Math.min(1, time / duration) : 0})` }} />
  </span>;
}
