"use client";

import Link from "next/link";
import { ChevronDown, MicVocal, Minimize2 } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { DemoBadge, PlayButton, ProgressBar, TransportRow } from "./controls";
import { LiveLyrics } from "./lyrics";
import { Cover, DownloadButton, HeartButton } from "./pieces";
import { usePlayer } from "./player";
import { useWide } from "./use-wide";

/**
 * What opens over the page. On a phone, the full player (screen 2) with the lyrics below it (screen 3). On a computer only the lyrics, between the
 * header and the player's bar, which stays usable: the song's cover and data live on its own page and in the panel beside the page.
 */
export function NowPlaying() {
  const { open, current } = usePlayer();
  const wide = useWide();
  if (!open || !current) return null;
  return wide ? <LyricsStage /> : <PhonePlayer />;
}

/**
 * While open: the page does not scroll, focus starts on the close button and returns after, Escape closes, and so does the browser's back button
 * (a history step of its own, keeping the router's state). Returns the close action.
 */
function useOverlay(closeRef: RefObject<HTMLButtonElement | null>) {
  const { setOpen } = usePlayer();
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    closeRef.current?.focus();
    window.history.pushState({ ...(window.history.state as object | null), musicPlayer: true }, "");
    const onPop = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeOverlay(setOpen); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = overflow;
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [closeRef, setOpen]);
  return () => closeOverlay(setOpen);
}

/** Goes back through the history step the overlay added, when it is still there. */
function closeOverlay(setOpen: (open: boolean) => void) {
  if ((window.history.state as { musicPlayer?: boolean } | null)?.musicPlayer) window.history.back();
  else setOpen(false);
}

/** The lyrics over the page, on a computer, as large as a stage: the line that sounds in white, the rest in the accent. */
function LyricsStage() {
  const { current, songHref } = usePlayer();
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useOverlay(closeRef);
  if (!current) return null;
  return <section role="dialog" aria-modal="false" aria-label={`Letra de «${current.title}»`}
    className="fixed inset-x-0 top-(--music-bar) bottom-22 z-30 flex flex-col bg-[color-mix(in_srgb,var(--color-accent)_30%,var(--color-bg))]">
    <header className="flex items-center justify-between gap-4 px-8 pt-5">
      <p className="m-0 min-w-0 truncate font-semibold text-ink">
        <Link href={songHref(current)} onClick={close} className="text-ink no-underline decoration-2 underline-offset-4 hover:underline">{current.title}</Link>
        <span className="text-muted"> · {current.artist}</span>
      </p>
      <button ref={closeRef} type="button" onClick={close} aria-label="Cerrar la letra" title="Cerrar la letra"
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-[background-color,color,scale] duration-150 hover:bg-ink/10 hover:text-ink active:scale-92 motion-reduce:active:scale-100">
        <Minimize2 size={20} aria-hidden="true" />
      </button>
    </header>
    <LiveLyrics key={current.id} size="lg" className="mx-auto w-full max-w-5xl px-8 pt-10" />
  </section>;
}

/** The phone's full player: cover, song, progress and every control, and the lyrics on the accent when scrolling down. */
function PhonePlayer() {
  const { current, context } = usePlayer();
  const closeRef = useRef<HTMLButtonElement>(null);
  const lyricsRef = useRef<HTMLElement>(null);
  const close = useOverlay(closeRef);
  if (!current) return null;
  return <div role="dialog" aria-modal="true" aria-label={`Reproduciendo «${current.title}»`} className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-bg text-ink">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[85dvh] bg-[radial-gradient(120%_70%_at_50%_0%,var(--color-accent-wash),transparent_70%)]" />
    <div className="relative mx-auto grid max-w-xl grid-cols-1">
      <section aria-label="Reproductor" className="flex min-h-dvh flex-col gap-5 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-5">
        <header className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2">
          <button ref={closeRef} type="button" onClick={close} aria-label="Cerrar el reproductor"
            className="grid size-11 place-items-center rounded-full bg-ink/10 text-ink transition-[background-color,scale] duration-150 hover:bg-ink/20 active:scale-92 motion-reduce:active:scale-100">
            <ChevronDown size={24} aria-hidden="true" />
          </button>
          <p className="m-0 grid min-w-0 text-center">
            <span className="text-xs font-medium tracking-wide text-muted uppercase">Reproduciendo desde</span>
            <span className="truncate text-sm font-semibold">{context || current.album}</span>
          </p>
        </header>
        <div className="grid min-h-0 grow place-items-center">
          <Cover src={current.cover} sizes="90vw" priority
            className="aspect-square w-full max-w-[min(100%,clamp(6rem,calc(100dvh-25rem),32rem))] rounded-[1.75rem] shadow-[0_24px_64px_rgb(0_0_0/0.55)]" />
        </div>
        <div className="flex items-center gap-3">
          <div className="grid min-w-0 grow">
            <h2 className="m-0 truncate font-display text-2xl font-bold tracking-tight">{current.title}</h2>
            <p className="m-0 flex min-w-0 items-center gap-2 text-muted"><span className="truncate">{current.artist}{current.album ? ` · ${current.album}` : ""}</span><DemoBadge /></p>
          </div>
          <div className="-mr-2 flex shrink-0">
            <DownloadButton track={current} />
            <HeartButton track={current} />
          </div>
        </div>
        <ProgressBar />
        <TransportRow />
        <button type="button" onClick={() => lyricsRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })}
          className="mx-auto inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-muted transition-colors hover:text-ink">
          <MicVocal size={18} aria-hidden="true" />Letra
        </button>
      </section>
      <section ref={lyricsRef} aria-label="Letra" className="px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <div className="flex h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-[1.75rem] bg-[color-mix(in_srgb,var(--color-accent)_30%,var(--color-bg))] text-ink">
          <header className="px-6 pt-6 pb-2">
            <p className="m-0 text-sm font-bold tracking-wide text-ink/70 uppercase">Letra</p>
            <p className="m-0 truncate text-sm font-semibold text-ink/70">{current.title} · {current.artist}</p>
          </header>
          <LiveLyrics key={current.id} size="md" className="px-6 pt-4" />
          <footer className="grid gap-3 px-6 pt-2 pb-5">
            <ProgressBar />
            <div className="flex justify-center"><PlayButton size="md" /></div>
          </footer>
        </div>
      </section>
    </div>
  </div>;
}
