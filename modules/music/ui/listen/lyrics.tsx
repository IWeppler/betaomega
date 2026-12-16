"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { activeLine, lineWords, parseLyrics, wordFill, type Lyrics } from "../../domain/player";
import { useClock, usePlayer } from "./player";

// The lyrics, drawn the same way wherever they appear: the phone's player, the desktop view over the page, the panel beside it and the song's
// own page. The lyrics of the song that plays, when they carry times, are karaoke: the line being sung fills in white word by word, as the
// voice goes; the lines already sung dim, the ones to come wait in grey. Any other lyrics are plain text.

export const useParsed = (text: string | undefined) => useMemo(() => (text === undefined ? null : parseLyrics(text)), [text]);

/** The line being sung, when `live` (the lyrics are the current song's and carry times); else -1. */
export function useActiveLine(lyrics: Lyrics | null, live: boolean) {
  const { time } = useClock();
  return live && lyrics?.synced ? activeLine(lyrics.lines, time) : -1;
}

/**
 * Keeps the sung line at a third of `box`, unless the person scrolled it in the last four seconds. Returns what marks that scroll: put it on the
 * box's wheel, touch and key events.
 */
export function useFollowLine(box: RefObject<HTMLElement | null>, active: number) {
  const [touched, setTouched] = useState(0);
  useEffect(() => {
    const element = box.current;
    const line = element?.querySelector<HTMLElement>(`[data-line="${active}"]`);
    if (!element || !line || Date.now() - touched < 4000) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ top: line.offsetTop - element.clientHeight / 3, behavior: reduce ? "auto" : "smooth" });
  }, [active, box, touched]);
  return { mark: () => setTouched(Date.now()), release: () => setTouched(0) };
}

const sizes = { md: "text-2xl leading-tight sm:text-3xl", lg: "text-3xl leading-tight xl:text-5xl xl:leading-[1.1]", sm: "text-lg leading-snug" };

/**
 * The line being sung: every word twice, grey underneath and white on top, the white cut to how much of the word is sung. The cut is painted
 * every frame from the audio itself, so it moves with the voice and not in steps.
 */
function KaraokeLine({ lines, n: line }: { lines: Lyrics["lines"]; n: number }) {
  const { audioTime } = usePlayer();
  const words = useMemo(() => lineWords(lines, line), [lines, line]);
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const now = audioTime();
      words.forEach((word, n) => refs.current[n]?.style.setProperty("--sung", String(wordFill(word, now))));
      frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [audioTime, words]);
  return <>{words.map((word, n) => <Fragment key={n}>
    {n > 0 && " "}
    <span ref={element => { refs.current[n] = element; }} className="relative inline-block max-w-full text-ink/40" style={{ "--sung": 0 } as React.CSSProperties}>
      {word.text}
      <span aria-hidden="true" className="absolute inset-0 text-ink [clip-path:inset(-0.2em_calc((1-var(--sung))*100%)_-0.2em_0)]">{word.text}</span>
    </span>
  </Fragment>)}</>;
}

/** `accent`: dark ink on the accent (the panel beside the page). `dark`: white on the dark ground. Only for plain, not live, lyrics. */
const plainTones = { accent: "", dark: "text-ink" };

/**
 * The lines. Live (with `onSeek` and times) they are karaoke and each line is a button that jumps the song there; otherwise plain text. `limit`
 * keeps the first lines with words (a preview).
 */
export function LyricLines({ lyrics, active, size = "md", tone = "dark", onSeek, limit }: {
  lyrics: Lyrics; active: number; size?: keyof typeof sizes; tone?: keyof typeof plainTones; onSeek?: (seconds: number) => void; limit?: number;
}) {
  const text = `font-bold tracking-tight wrap-anywhere ${sizes[size]}`;
  if (!lyrics.synced || !onSeek) {
    const lines = limit ? lyrics.lines.filter(line => line.text).slice(0, limit) : lyrics.lines;
    return <div className={`grid gap-1 ${text} ${plainTones[tone]}`}>
      {lines.map((line, n) => (line.text ? <p key={n} className="m-0">{line.text}</p> : <span key={n} aria-hidden="true" className="h-4" />))}
    </div>;
  }
  return <ol className="m-0 grid list-none gap-5 p-0">
    {lyrics.lines.map((line, n) => {
      const now = n === active;
      return <li key={n} data-line={n}>
        <button type="button" onClick={() => onSeek(line.time ?? 0)} aria-current={now ? "true" : undefined}
          className={`w-full text-left transition-colors duration-300 motion-reduce:transition-none ${text} ${now ? "" : n < active ? "text-ink/30 hover:text-ink/60" : "text-ink/45 hover:text-ink/70"}`}>
          {now && line.text ? <KaraokeLine lines={lyrics.lines} n={n} /> : line.text || "♪"}
        </button>
      </li>;
    })}
  </ol>;
}

/** The current song's lyrics, live: karaoke, they follow the song and a tap jumps to a line. For the full views (the phone's, the desktop's). */
export function LiveLyrics({ size, className = "" }: { size: "md" | "lg"; className?: string }) {
  const { lyrics: text, seek } = usePlayer();
  const lyrics = useParsed(text);
  const active = useActiveLine(lyrics, true);
  const box = useRef<HTMLDivElement>(null);
  const { mark, release } = useFollowLine(box, active);
  return <div ref={box} onWheel={mark} onTouchMove={mark} onKeyDown={mark} tabIndex={lyrics?.lines.length ? 0 : undefined}
    className={`relative min-h-0 grow overflow-y-auto overscroll-contain pb-[40%] [mask-image:linear-gradient(to_bottom,transparent,black_1.5rem,black_85%,transparent)] ${className}`}>
    {lyrics === null && <p className={`m-0 font-bold text-ink/60 ${size === "lg" ? "text-3xl" : "text-xl"}`}>Cargando la letra…</p>}
    {lyrics && !lyrics.lines.length && <p className={`m-0 font-bold leading-snug ${size === "lg" ? "text-4xl" : "text-2xl"}`}>Esta canción todavía no tiene letra.</p>}
    {lyrics && lyrics.lines.length > 0 && <LyricLines lyrics={lyrics} active={active} size={size} onSeek={seconds => { release(); seek(seconds); }} />}
  </div>;
}
