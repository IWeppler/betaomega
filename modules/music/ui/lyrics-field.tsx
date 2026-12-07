"use client";

import { Check, Pause, Play, RotateCcw, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../domain/catalog";
import { activeLine, editRows, lyricsValue, markRow, syncRows, type SyncRow } from "../domain/player";
import { Button, fieldClass, Notice } from "./controls";

// A song's lyrics in the panel, in two steps. «Letra»: the words alone, one sung phrase per row. «Sincronizar»: the song plays and the person
// taps «Marcar» as each row starts; that is all the site needs for its karaoke (the words of a row fill in across the time until the next).

type Step = "words" | "sync";

export function LyricsField({ siteId, audioPath, initial, onChange }: {
  siteId: string; audioPath: string | null; initial: string; onChange: (value: string) => void;
}) {
  const [rows, setRows] = useState<SyncRow[]>(() => syncRows(initial));
  const [words, setWords] = useState(() => rows.map(row => row.text).join("\n"));
  const [step, setStep] = useState<Step>("words");
  const marked = rows.filter(row => row.time !== null).length;
  const [lost, setLost] = useState(false);

  const update = (next: SyncRow[]) => { setRows(next); onChange(lyricsValue(next)); };
  const write = (text: string) => {
    setWords(text);
    const next = editRows(text, rows);
    setLost(marked > 0 && next.every(row => row.time === null));
    update(next);
  };

  const status = !rows.length ? "Sin letra"
    : marked === rows.length ? "Sincronizada"
    : marked ? `Marcados ${marked} de ${rows.length}` : "Sin sincronizar";

  return <div className="grid gap-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="tablist" aria-label="Pasos de la letra" className="inline-flex rounded-control border border-line-strong bg-sunken p-1">
        {([["words", "1. Letra"], ["sync", "2. Sincronizar"]] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={step === id} onClick={() => setStep(id)}
            className={`min-h-10 rounded-[calc(var(--radius-control)-4px)] px-4 text-sm font-semibold transition-colors ${step === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
            {label}
          </button>)}
      </div>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${marked && marked === rows.length ? "bg-accent-soft text-ink" : "bg-sunken text-muted"}`}>
        {marked > 0 && marked === rows.length && <Check size={16} aria-hidden="true" />}{status}
      </span>
    </div>

    {step === "words"
      ? <div className="grid gap-2">
        <p className="m-0 text-sm text-muted">Pegá o escribí la letra: <strong className="text-ink">una frase por renglón</strong>, como se canta. Dejá un renglón vacío donde la voz descansa (un solo instrumental). Después pasá a «Sincronizar».</p>
        <textarea id="track-lyrics" aria-label="Letra" rows={12} value={words} onChange={event => write(event.target.value)} className={`${fieldClass} leading-relaxed`} spellCheck
          placeholder={"Gloria a Dios en las alturas\ny en la tierra paz\n\nAleluya"} />
        {lost && <Notice tone="warn">Agregaste o quitaste renglones, así que los tiempos se borraron. Volvé a sincronizar.</Notice>}
        {marked > 0 && !lost && <p className="m-0 text-sm text-muted">Corregir palabras no borra los tiempos; agregar o quitar un renglón sí.</p>}
      </div>
      : <SyncTool siteId={siteId} audioPath={audioPath} rows={rows} onRows={update} />}
  </div>;
}

/** Where the person taps along with the song. Space or Enter on the big button marks too, so it can be done without looking. */
function SyncTool({ siteId, audioPath, rows, onRows }: { siteId: string; audioPath: string | null; rows: SyncRow[]; onRows: (rows: SyncRow[]) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [source, setSource] = useState<{ path: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const next = rows.findIndex(row => row.time === null);
  const done = rows.length > 0 && next === -1;
  const playingRow = useMemo(() => (done ? activeLine(rows, time) : -1), [done, rows, time]);
  const url = source?.path === audioPath ? source.url : "";

  // The stored audio is private: the panel asks for an address that lasts an hour.
  useEffect(() => {
    if (!audioPath || source?.path === audioPath) return;
    let live = true;
    fetch(`/api/sites/${siteId}/music/audio?${new URLSearchParams({ path: audioPath })}`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => null) as { url?: string; error?: string } | null;
        if (!response.ok || !data?.url) throw new Error(data?.error ?? "No se pudo abrir el audio.");
        if (live) { setSource({ path: audioPath, url: data.url }); setError(""); }
      })
      .catch((failure: Error) => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [audioPath, siteId, source?.path]);

  // The row to mark (or the one playing, once done) stays in view.
  const focus = done ? playingRow : next;
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>(`[data-row="${focus}"]`);
    if (row && list.current) list.current.scrollTo({ top: row.offsetTop - list.current.clientHeight / 2 + row.clientHeight / 2, behavior: "smooth" });
  }, [focus]);

  if (!rows.length) return <Notice tone="warn">Primero escribí la letra en el paso 1.</Notice>;
  if (!audioPath) return <Notice tone="warn">Subí el audio de la canción para sincronizar la letra.</Notice>;

  const toggle = () => { const element = audio.current; if (element) void (element.paused ? element.play() : element.pause()); };
  const jump = (seconds: number) => { if (audio.current) audio.current.currentTime = Math.max(0, seconds); };
  const mark = () => {
    const element = audio.current;
    if (!element || next === -1) return;
    if (element.paused) { void element.play(); return; }
    onRows(markRow(rows, next, element.currentTime));
  };
  const undo = () => {
    const last = (next === -1 ? rows.length : next) - 1;
    if (last < 0) return;
    const at = rows[last].time ?? 0;
    onRows(rows.map((row, n) => (n === last ? { ...row, time: null } : row)));
    jump(at - 3);
  };
  // «Marcar desde acá»: that row and the ones after wait again, and the song goes back to a little before it.
  const from = (n: number) => {
    const before = rows[n].time ?? rows.slice(0, n).findLast(row => row.time !== null)?.time ?? 0;
    onRows(rows.map((row, index) => (index < n ? row : { ...row, time: null })));
    jump(before - 3);
  };

  const current = next === -1 ? null : rows[next];
  return <div className="grid gap-3 rounded-field border border-line bg-sunken p-3 sm:p-4">
    {error && <Notice>{error}</Notice>}
    {url && <audio ref={audio} src={url} preload="auto" onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
      onLoadedMetadata={event => setDuration(event.currentTarget.duration)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />}

    <div className="flex items-center gap-3">
      <Button onClick={toggle} disabled={!url} aria-label={playing ? "Pausar" : "Reproducir"} className="size-11 shrink-0 rounded-full px-0">
        {playing ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" className="translate-x-px" aria-hidden="true" />}
      </Button>
      <span className="w-12 text-right text-sm text-muted tabular-nums">{formatDuration(time)}</span>
      <input type="range" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} onChange={event => jump(Number(event.target.value))} disabled={!url}
        aria-label="Posición en la canción" className="h-6 min-w-0 flex-1 accent-[var(--color-accent)]" />
      <span className="w-12 text-sm text-muted tabular-nums">{formatDuration(duration || null)}</span>
    </div>

    {current
      ? <div className="grid gap-3 rounded-field bg-surface p-4 text-center">
        <p className="m-0 text-sm text-muted">{next === 0 && !playing ? "Dale play y tocá «Marcar» justo cuando empieza a cantarse cada renglón." : current.text ? "Tocá cuando empiece:" : "Pausa: tocá cuando la voz termina."}</p>
        <p className="m-0 text-2xl font-bold text-balance text-ink">{current.text || "♪"}</p>
        {rows[next + 1] && <p className="m-0 truncate text-muted">Después: {rows[next + 1].text || "♪ pausa"}</p>}
        <Button variant="primary" onClick={mark} disabled={!url} className="min-h-14 w-full text-lg">
          {playing ? `Marcar renglón ${next + 1} de ${rows.length}` : "Reproducir y empezar"}
        </Button>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={undo} disabled={next === 0}><Undo2 size={18} aria-hidden="true" />Deshacer el último</Button>
          <Button onClick={() => from(0)} disabled={next === 0}><RotateCcw size={18} aria-hidden="true" />Empezar de nuevo</Button>
        </div>
      </div>
      : <div className="grid gap-2 rounded-field bg-surface p-4">
        <p className="m-0 flex items-center gap-2 font-semibold text-ink"><Check size={18} aria-hidden="true" />Listo: cada renglón tiene su tiempo. Guardá la canción.</p>
        <p className="m-0 text-sm text-muted">Escuchala de nuevo: el renglón que suena se marca abajo. Si uno entra tarde o temprano, tocá «Marcar desde acá» en él.</p>
      </div>}

    <ol ref={list} className="relative m-0 grid max-h-72 list-none gap-1 overflow-y-auto p-0">
      {rows.map((row, n) => {
        const on = n === focus;
        return <li key={n} data-row={n} className={`flex items-center gap-3 rounded-field px-3 py-1.5 ${on ? "bg-accent-soft" : ""}`}>
          <span className="w-14 shrink-0 text-sm text-muted tabular-nums">{row.time === null ? "—" : formatClock(row.time)}</span>
          <span className={`min-w-0 flex-1 truncate ${row.text ? "text-ink" : "text-muted"} ${on ? "font-semibold" : ""}`}>{row.text || "♪ pausa"}</span>
          {row.time !== null && <button type="button" onClick={() => from(n)} className="min-h-9 shrink-0 rounded-control px-2 text-sm font-semibold text-muted hover:bg-sunken hover:text-ink">Marcar desde acá</button>}
        </li>;
      })}
    </ol>
  </div>;
}

/** "1:23.4": a row's time, to the tenth. */
const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;
