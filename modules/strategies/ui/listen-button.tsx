"use client";

import { Pause, Play, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { pickSpanishVoice } from "../domain/speech";

const never = () => () => {};
const canSpeak = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

/**
 * Reads the strategy aloud with the browser's own voice (Web Speech API): nothing is sent anywhere and nothing costs. `pieces` come already cut
 * (strategySpeech). A browser without speech shows no button. Leaving the page stops the reading; the page gives it a `key` per strategy, so
 * going to the next one stops it too.
 */
export function ListenButton({ pieces, className, stopClassName }: { pieces: string[]; className: string; stopClassName: string }) {
  const supported = useSyncExternalStore(never, canSpeak, () => false);
  const [state, setState] = useState<"idle" | "speaking" | "paused">("idle");
  // Each start gets a number: the end of an older reading, cancelled by a newer one, must not reset the buttons.
  const run = useRef(0);

  useEffect(() => {
    if (!canSpeak()) return;
    // Chrome loads its voices on the first ask; asking now has them ready for the first click.
    window.speechSynthesis.getVoices();
    // The counter, not a DOM node: the cleanup must see its latest value, so it keeps the ref itself.
    const runs = run;
    return () => { runs.current++; window.speechSynthesis.cancel(); };
  }, []);

  if (!supported || pieces.length === 0) return null;

  const start = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const id = ++run.current;
    const voice = pickSpanishVoice(synth.getVoices());
    pieces.forEach((text, n) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice?.lang ?? "es-AR";
      if (voice) utterance.voice = voice;
      if (n === pieces.length - 1) utterance.onend = () => { if (run.current === id) setState("idle"); };
      utterance.onerror = event => { if (run.current === id && event.error !== "interrupted" && event.error !== "canceled") setState("idle"); };
      synth.speak(utterance);
    });
    setState("speaking");
  };
  const toggle = () => {
    if (state === "idle") start();
    else if (state === "speaking") { window.speechSynthesis.pause(); setState("paused"); }
    else { window.speechSynthesis.resume(); setState("speaking"); }
  };
  const stop = () => { run.current++; window.speechSynthesis.cancel(); setState("idle"); };

  const [Icon, label] = state === "idle" ? [Volume2, "Escuchar"] : state === "speaking" ? [Pause, "Pausar"] : [Play, "Seguir"];
  return <>
    <button type="button" className={className} onClick={toggle}><Icon size={18} aria-hidden="true" />{label}</button>
    {state !== "idle" && <button type="button" className={stopClassName} onClick={stop} aria-label="Detener la lectura" title="Detener la lectura">
      <Square size={16} aria-hidden="true" />
    </button>}
  </>;
}
