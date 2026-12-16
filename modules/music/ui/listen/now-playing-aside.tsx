"use client";

import Link from "next/link";
import { LyricLines, useParsed } from "./lyrics";
import { Cover, DownloadButton, HeartButton, ShareButton } from "./pieces";
import { usePlayer } from "./player";

/**
 * Beside the page, on a computer, while a song is loaded: its cover and data (with favourite and share), a preview of its lyrics with «Mostrar
 * letra», and what comes next. One more box of the page's bento, the whole height between the bar (--music-bar) and the player (5.5rem, and the 12 px gap), with every corner round; scrolling
 * inside itself; the page's column, with its footer, runs beside it.
 */
export function NowPlayingAside() {
  const { current, context, lyrics: text, setOpen, songHref, upNext, jump } = usePlayer();
  const lyrics = useParsed(text);
  if (!current) return null;
  const hasLines = Boolean(lyrics?.lines.some(line => line.text));
  return <aside aria-label="Sonando ahora" className="sticky top-(--music-bar) mb-3 hidden h-[calc(100dvh-var(--music-bar)-6.25rem)] w-80 shrink-0 self-start overflow-y-auto overscroll-contain rounded-[1.25rem] bg-surface lg:block xl:w-96">
    <div className="grid gap-4 p-5">
      <p className="m-0 truncate text-sm font-semibold text-muted">{context || current.album}</p>
      <Link href={songHref(current)} tabIndex={-1} aria-hidden="true" className="group block overflow-hidden rounded-card">
        <Cover src={current.cover} sizes="384px" className="aspect-square w-full rounded-card" />
      </Link>
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 grow">
          <Link href={songHref(current)} className="truncate text-xl font-bold tracking-tight text-ink no-underline decoration-2 underline-offset-4 hover:text-accent-text hover:underline">{current.title}</Link>
          <span className="truncate text-muted">{current.artist}</span>
        </div>
        <div className="-mt-1 -mr-2 flex shrink-0">
          <DownloadButton track={current} />
          <ShareButton track={current} />
          <HeartButton track={current} />
        </div>
      </div>
      {text === undefined
        ? <p className="m-0 rounded-card bg-sunken p-4 text-sm text-muted">La letra aparece al reproducir la canción.</p>
        : hasLines && lyrics && <section aria-label="Vista previa de la letra" className="relative grid gap-2 overflow-hidden rounded-card bg-accent p-4 text-accent-ink">
          <p className="m-0 text-sm font-bold">Vista previa de la letra</p>
          <div className="max-h-28 overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
            <LyricLines lyrics={lyrics} active={-1} size="sm" tone="accent" limit={4} />
          </div>
          <button type="button" onClick={() => setOpen(true)}
            className="justify-self-end rounded-full bg-accent-ink px-4 py-2 text-sm font-semibold text-accent transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 motion-reduce:active:scale-100">
            Mostrar letra
          </button>
        </section>}
      {upNext.length > 0 && <section className="grid gap-2">
        <h2 className="m-0 text-base font-bold">A continuación</h2>
        <ol className="m-0 grid list-none gap-1 p-0">
          {upNext.map(track => <li key={track.id}>
            <button type="button" onClick={() => jump(track.id)}
              className="group flex min-h-12 w-full items-center gap-3 rounded-field p-1.5 text-left transition-colors hover:bg-ink/5">
              <Cover src={track.cover} sizes="40px" className="size-10 rounded-md" />
              <span className="grid min-w-0"><span className="truncate text-sm font-semibold text-ink">{track.title}</span><span className="truncate text-xs text-muted">{track.artist}</span></span>
            </button>
          </li>)}
        </ol>
      </section>}
    </div>
  </aside>;
}
