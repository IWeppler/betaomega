"use client";

import { useEffect, useRef, useState } from "react";

// A glitch burst on the site's title: the word shakes and a few thin horizontal slices of it slide sideways, and at the burst's peak it
// turns into the next word, then rests. Every cycle draws new random keyframes, so no two bursts look the same.
// Under reduced motion nothing moves and the first word stays.
const cycle = 3500; // ms per cycle: each word is on screen for one cycle
const burst = { start: 0.5, end: 0.7 }; // part of the cycle that glitches
const shake = { velocity: 15, x: 0.2, y: 0.2 }; // steps per second, amplitude as a fraction of the word's size
const slice = { count: 6, velocity: 15, minHeight: 0.02, maxHeight: 0.15, shift: 0.3 };

// 0 outside the burst, rising to 1 at its middle and back to 0: the glitch swells and fades.
function intensity(t: number) {
  if (t < burst.start || t > burst.end) return 0;
  const middle = (burst.start + burst.end) / 2;
  return t < middle ? (t - burst.start) / (middle - burst.start) : (burst.end - t) / (burst.end - middle);
}
const jitter = (t: number) => 2 * (Math.random() - 0.5) * intensity(t);
const stepsOf = (velocity: number) => Math.floor((velocity * cycle) / 1000) + 1;

function shakeFrames(): Keyframe[] {
  const steps = stepsOf(shake.velocity);
  return Array.from({ length: steps }, (_, i) => {
    const t = i / steps;
    return { transform: `translate3d(${jitter(t) * shake.x * 100}%, ${jitter(t) * shake.y * 100}%, 0)` };
  });
}

// A full-width band of the word, between minHeight and maxHeight tall, somewhere in its height.
function band() {
  const height = Math.round((slice.minHeight + Math.random() * (slice.maxHeight - slice.minHeight)) * 100);
  const top = Math.floor(Math.random() * (100 - height));
  return `polygon(100% ${top}%, 100% ${top + height}%, 0% ${top + height}%, 0% ${top}%)`;
}

function sliceFrames(): Keyframe[] {
  const steps = stepsOf(slice.velocity);
  return Array.from({ length: steps }, (_, i) => {
    const t = i / steps;
    if (intensity(t) === 0) return { opacity: 0, transform: "none", clipPath: "inset(0)" };
    return { opacity: 1, transform: `translate3d(${jitter(t) * slice.shift * 100}%, 0, 0)`, clipPath: band() };
  });
}

export function GlitchTitle({ words, className }: { words: string[]; className?: string }) {
  const [current, setCurrent] = useState(0);
  const word = useRef<HTMLSpanElement>(null);
  const slices = useRef<(HTMLSpanElement | null)[]>([]);
  const count = words.length;

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let running: Animation[] = [];
    let swap: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const stop = () => { clearTimeout(swap); running.forEach((animation) => animation.cancel()); running = []; };
    const play = () => {
      stop();
      if (stopped || !word.current) return;
      if (motion.matches) { setCurrent(0); return; }
      const timing = (velocity: number): KeyframeAnimationOptions => ({ duration: cycle, easing: `steps(${stepsOf(velocity)}, jump-start)` });
      running = [
        word.current.animate(shakeFrames(), timing(shake.velocity)),
        ...slices.current.flatMap((layer) => layer ? [layer.animate(sliceFrames(), timing(slice.velocity))] : []),
      ];
      // The word changes at the burst's peak, hidden by the slices.
      if (count > 1) swap = setTimeout(() => setCurrent((index) => (index + 1) % count), cycle * (burst.start + burst.end) / 2);
      // New random frames for the next cycle, so the glitch never repeats itself.
      running[0].onfinish = play;
    };

    play();
    motion.addEventListener("change", play);
    return () => { stopped = true; motion.removeEventListener("change", play); stop(); };
  }, [count]);

  const text = words[current % count];
  // Every word sits in one grid cell. The hidden copies of all the words keep the cell as big as the longest one, so the page below never
  // jumps when the word changes. Readers of the screen hear only the first word (the site's name), once.
  // overflow-x-clip keeps the shake from widening the page on a phone; it also clips the other axis, so the padding (taken back by the
  // margin) leaves room for the descenders of a tight line height ("g", "q").
  const layer = "col-start-1 row-start-1 justify-self-center";
  return <h1 className={`grid overflow-x-clip ${className ?? ""} -my-[0.2em] py-[0.2em]`}>
    <span className="sr-only">{words[0]}</span>
    {words.map((w) => <span key={w} aria-hidden="true" className={`invisible ${layer}`}>{w}</span>)}
    <span ref={word} aria-hidden="true" className={layer}>{text}</span>
    {Array.from({ length: slice.count }, (_, i) => <span
      key={i}
      ref={(element) => { slices.current[i] = element; }}
      aria-hidden="true"
      className={`pointer-events-none opacity-0 select-none ${layer}`}
    >{text}</span>)}
  </h1>;
}
