"use client";

import { LoaderCircle, MicVocal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { clockText } from "./pieces";
import { useClock, usePlayer } from "./player";

// The player's buttons and its progress bar, shared by the bar at the bottom, the full player and the lyrics.

const press = "transition-[background-color,color,scale] duration-150 ease-out active:scale-92 motion-reduce:active:scale-100";

/** Play or pause; a spinner while the song is on its way. `tone` "ink" is for the accent ground of the lyrics. */
export function PlayButton({ size = "md", tone = "accent" }: { size?: "xs" | "sm" | "md" | "lg"; tone?: "accent" | "ink" }) {
  const { status, toggle, current } = usePlayer();
  const playing = status === "playing" || status === "loading";
  const box = { xs: "size-10", sm: "size-11", md: "size-14", lg: "size-18" }[size];
  const icon = { xs: 18, sm: 20, md: 24, lg: 30 }[size];
  const colors = tone === "accent" ? "bg-accent text-accent-ink hover:bg-accent-hover" : "bg-accent-ink text-accent hover:opacity-90";
  return <button type="button" onClick={toggle} disabled={!current} aria-label={playing ? "Pausar" : "Reproducir"}
    className={`grid ${box} shrink-0 place-items-center rounded-full ${colors} ${press} disabled:opacity-50`}>
    {status === "loading"
      ? <LoaderCircle size={icon} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      : playing ? <Pause size={icon} fill="currentColor" aria-hidden="true" /> : <Play size={icon} fill="currentColor" className="translate-x-px" aria-hidden="true" />}
  </button>;
}

const roundButton = `grid size-12 shrink-0 place-items-center rounded-full text-ink hover:bg-ink/10 ${press}`;
const smallButton = `grid size-10 shrink-0 place-items-center rounded-full text-ink hover:bg-ink/10 ${press}`;

export function SkipButtons({ children, compact = false }: { children?: React.ReactNode; compact?: boolean }) {
  const { next, previous } = usePlayer();
  const icon = compact ? 20 : 24;
  return <>
    <button type="button" onClick={previous} aria-label="Anterior" className={compact ? smallButton : roundButton}><SkipBack size={icon} fill="currentColor" aria-hidden="true" /></button>
    {children}
    <button type="button" onClick={next} aria-label="Siguiente" className={compact ? smallButton : roundButton}><SkipForward size={icon} fill="currentColor" aria-hidden="true" /></button>
  </>;
}

const repeatNames = { off: "Repetir: apagado", all: "Repetir: toda la lista", one: "Repetir: esta canción" } as const;

/** Shuffle, previous, play, next and repeat, in a row. `compact` is the desktop bar's: smaller and close together. */
export function TransportRow({ compact = false }: { compact?: boolean }) {
  const { shuffle, toggleShuffle, repeat, cycleRepeat } = usePlayer();
  const lit = (on: boolean) => (on ? "text-accent-text" : "text-muted hover:text-ink");
  const button = compact ? smallButton : roundButton;
  const icon = compact ? 18 : 22;
  return <div className={`flex items-center ${compact ? "justify-center gap-2" : "justify-between"}`}>
    <button type="button" onClick={toggleShuffle} aria-pressed={shuffle} aria-label="Aleatorio" className={`${button} ${lit(shuffle)}`}>
      <Shuffle size={icon} aria-hidden="true" />
    </button>
    <SkipButtons compact={compact}><PlayButton size={compact ? "xs" : "lg"} /></SkipButtons>
    <button type="button" onClick={cycleRepeat} aria-label={repeatNames[repeat]} className={`${button} ${lit(repeat !== "off")}`}>
      {repeat === "one" ? <Repeat1 size={icon} aria-hidden="true" /> : <Repeat size={icon} aria-hidden="true" />}
    </button>
  </div>;
}

/** Opens or closes the lyrics over the page (desktop). */
export function LyricsToggle() {
  const { open, setOpen, current } = usePlayer();
  return <button type="button" onClick={() => setOpen(!open)} aria-pressed={open} aria-label="Letra" title="Letra" disabled={!current}
    className={`${smallButton} ${open ? "text-accent-text" : "text-muted hover:text-ink"}`}>
    <MicVocal size={18} aria-hidden="true" />
  </button>;
}

/** Mute and the volume, for a computer (phones use their own buttons). */
export function VolumeControl() {
  const { volume, setVolume } = usePlayer();
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return <div className="flex items-center gap-1">
    <button type="button" onClick={() => setVolume(volume === 0 ? 0.8 : 0)} aria-label={volume === 0 ? "Activar el sonido" : "Silenciar"} className={`${smallButton} text-muted hover:text-ink`}>
      <Icon size={18} aria-hidden="true" />
    </button>
    <input type="range" min={0} max={100} step={1} value={Math.round(volume * 100)} onChange={event => setVolume(Number(event.target.value) / 100)}
      aria-label="Volumen" aria-valuetext={`${Math.round(volume * 100)} %`}
      style={{ "--fill": `${volume * 100}%`, "--done": "var(--color-ink)", "--rest": "var(--color-line-strong)" } as CSSProperties}
      className={`${rangeClass} w-24`} />
  </div>;
}

/** A native range drawn thin: the part done in `--done`, the rest in `--rest`, up to `--fill`. */
const rangeClass = `h-6 cursor-pointer appearance-none bg-transparent disabled:cursor-default
  [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--done)_var(--fill),var(--rest)_var(--fill))]
  [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-(--done)
  [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-(--rest) [&::-moz-range-progress]:h-1 [&::-moz-range-progress]:rounded-full [&::-moz-range-progress]:bg-(--done)
  [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-(--done)`;

/**
 * The bar to move through the song, with the time heard and the time left (under it, or at its sides with `inline`, as in the desktop bar). A
 * native range: arrows, Home and End work, and readers say the time.
 */
export function ProgressBar({ tone = "accent", inline = false }: { tone?: "accent" | "ink"; inline?: boolean }) {
  const { seek, current, status, audioTime } = usePlayer();
  const { time, duration } = useClock();
  const total = duration || current?.durationSeconds || 0;
  const share = total ? Math.min(100, (time / total) * 100) : 0;
  const input = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  // The audio reports its place about four times a second: while it plays, the fill and the thumb follow it every frame instead, read straight
  // from the element, so the bar glides. Never while the person drags it.
  useEffect(() => {
    const element = input.current;
    if (!element || status !== "playing" || !total) return;
    let frame = 0;
    const paint = () => {
      if (!dragging.current) {
        const now = Math.min(total, audioTime());
        element.value = String(now);
        element.style.setProperty("--fill", `${(now / total) * 100}%`);
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [audioTime, status, total]);
  const track = tone === "accent" ? "var(--color-accent)" : "var(--color-accent-ink)";
  const rest = tone === "accent" ? "var(--color-line-strong)" : "color-mix(in srgb, var(--color-accent-ink) 25%, transparent)";
  const range = <input ref={input} type="range" min={0} max={Math.max(1, total)} step="any" value={Math.min(time, Math.max(1, total))} onChange={event => seek(Number(event.target.value))}
    onPointerDown={() => { dragging.current = true; }} onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}
    onKeyDown={event => { if (event.key.startsWith("Arrow")) { event.preventDefault(); seek(time + (event.key === "ArrowLeft" || event.key === "ArrowDown" ? -5 : 5)); } }}
    aria-label="Posición en la canción" aria-valuetext={`${clockText(time)} de ${clockText(total)}`} disabled={!current}
    style={{ "--fill": `${share}%`, "--done": track, "--rest": rest } as CSSProperties} className={`${rangeClass} w-full min-w-0`} />;
  const times = `text-xs font-medium tabular-nums ${tone === "accent" ? "text-muted" : "text-accent-ink/70"}`;
  if (inline) {
    return <div className="flex items-center gap-3">
      <span className={`${times} w-10 text-right`}>{clockText(time)}</span>{range}<span className={`${times} w-10`}>{clockText(total)}</span>
    </div>;
  }
  return <div className="grid gap-1">
    {range}
    <div className={`flex justify-between ${times}`}>
      <span>{clockText(time)}</span><span>-{clockText(Math.max(0, total - time))}</span>
    </div>
  </div>;
}

/** «Demo 20 s» beside the song while this person hears only its demo (no account). */
export function DemoBadge() {
  const { demo } = usePlayer();
  if (demo === null) return null;
  return <span title="Sin cuenta se escuchan los primeros segundos" className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">Demo {demo} s</span>;
}
