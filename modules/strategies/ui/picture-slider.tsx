"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

/**
 * The pictures of a strategy's page. On a phone, a slide: one picture at a time, swiped sideways (scroll snap) or moved with the arrows, and
 * dots that say which one is showing. From sm up both fit, side by side, and the controls are gone. Pictures are never cropped: each box
 * takes the height its picture needs.
 */
export function PictureSlider({ pictures }: { pictures: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const count = pictures.length;

  const go = (index: number) => {
    const element = track.current;
    if (!element) return;
    const next = Math.max(0, Math.min(count - 1, index));
    element.scrollTo({ left: next * element.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  const onScroll = () => {
    const element = track.current;
    if (element) setCurrent(Math.round(element.scrollLeft / element.clientWidth));
  };

  const control = "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center bg-bg/70 text-ink backdrop-blur-sm transition-opacity duration-150 hover:bg-bg disabled:pointer-events-none disabled:opacity-0 sm:hidden";
  return <div className="grid gap-3">
    <div className="relative">
      <div ref={track} onScroll={onScroll} aria-label="Imágenes" role="region" tabIndex={count > 1 ? 0 : undefined}
        className="flex items-start snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible">
        {/* Each picture keeps its own proportions, so tall ones show whole instead of cropped; width/height only reserve a portrait box until it loads. */}
        {pictures.map((src, n) => <span key={src} className="block w-full shrink-0 snap-center overflow-hidden rounded-card bg-sunken">
          <Image src={src} alt="" width={1000} height={1600} sizes="(max-width: 640px) 100vw, 500px" unoptimized priority={n === 0} className="block h-auto w-full" />
        </span>)}
      </div>
      {count > 1 && <>
        <button type="button" onClick={() => go(current - 1)} disabled={current === 0} aria-label="Imagen anterior" className={`${control} left-2`}><ChevronLeft size={22} aria-hidden="true" /></button>
        <button type="button" onClick={() => go(current + 1)} disabled={current === count - 1} aria-label="Imagen siguiente" className={`${control} right-2`}><ChevronRight size={22} aria-hidden="true" /></button>
      </>}
    </div>
    {count > 1 && <div className="flex justify-center sm:hidden">
      {pictures.map((src, n) => <button key={src} type="button" onClick={() => go(n)} aria-label={`Imagen ${n + 1} de ${count}`} aria-current={n === current || undefined}
        className="group/dot grid size-11 place-items-center">
        <span className="block h-1.5 w-6 bg-line-strong transition-colors duration-150 group-aria-current/dot:bg-ink" />
      </button>)}
    </div>}
  </div>;
}
