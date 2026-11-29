"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Strategy } from "../domain/strategy";
import { SeverityBadge } from "./severity-badge";

/** What a card needs of a strategy: its pictures, name and severity, and the key the search looks in. The rest is on its own page. */
export type StrategyCardData = Pick<Strategy, "id" | "slug" | "name" | "cover" | "hover" | "severity"> & { searchKey: string };

// The portal: the second picture opens through a circle from the centre while the cover is pulled in behind it, spinning, darkening and
// blurring, and a glowing ring rides the circle's edge until it leaves the frame. The ring is sized to the circle when it is fully open
// (circle(75%) of a 4:5 frame has a radius of 85% of its width), so both grow together with the same curve.
const open = "group-hover:[clip-path:circle(75%_at_50%_50%)] group-focus-visible:[clip-path:circle(75%_at_50%_50%)] group-data-open:[clip-path:circle(75%_at_50%_50%)]";
const timing = "duration-1400 ease-standard motion-reduce:transition-none";

/**
 * A strategy in the grid, the whole card one link. Under the pointer, or with the keyboard's focus, the second picture opens like a portal
 * over the cover. A strategy with only its cover just grows it by a hair.
 * A touch screen has no hover, so there the portal opens by itself while the card crosses the middle of the screen, and closes as it leaves.
 */
export function StrategyCard({ strategy, priority = false }: { strategy: StrategyCardData; priority?: boolean }) {
  const sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
  const portal = Boolean(strategy.cover && strategy.hover);
  const card = useRef<HTMLAnchorElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = card.current;
    if (!portal || !element || !matchMedia("(hover: none)").matches) return;
    // The middle fifth of the screen: a card opens while it crosses it, but only once the person has scrolled, never on arrival.
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "-40% 0px -40% 0px" });
    const start = () => {
      if (window.scrollY <= 0) return;
      window.removeEventListener("scroll", start);
      observer.observe(element);
    };
    window.addEventListener("scroll", start, { passive: true });
    start();
    return () => {
      window.removeEventListener("scroll", start);
      observer.disconnect();
    };
  }, [portal]);

  return <Link ref={card} href={`/${strategy.slug}`} data-open={inView || undefined} className="group grid content-start gap-3 no-underline">
    <span className="relative isolate block aspect-4/5 overflow-hidden bg-sunken">
      {strategy.cover && <Image src={strategy.cover} alt="" fill sizes={sizes} unoptimized priority={priority}
        className={`object-cover transition-[scale,rotate,filter] ${timing} ${portal
          ? "group-hover:scale-150 group-hover:rotate-12 group-hover:blur-sm group-hover:brightness-40 group-hover:saturate-200 group-focus-visible:scale-150 group-focus-visible:rotate-12 group-focus-visible:blur-sm group-focus-visible:brightness-40 group-focus-visible:saturate-200 group-data-open:scale-150 group-data-open:rotate-12 group-data-open:blur-sm group-data-open:brightness-40 group-data-open:saturate-200"
          : "group-hover:scale-103 group-focus-visible:scale-103"}`} />}
      {strategy.hover && <Image src={strategy.hover} alt="" fill sizes={sizes} unoptimized
        className={portal
          ? `scale-140 -rotate-12 object-cover [clip-path:circle(0%_at_50%_50%)] transition-[clip-path,scale,rotate] ${timing} group-hover:scale-100 group-hover:rotate-0 group-focus-visible:scale-100 group-focus-visible:rotate-0 group-data-open:scale-100 group-data-open:rotate-0 ${open}`
          : "object-cover"} />}
      {portal && <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[170%] -translate-1/2 scale-0 rounded-full border-2 border-accent-text opacity-0 shadow-[0_0_40px_12px_var(--color-accent),inset_0_0_40px_12px_var(--color-accent)] transition-[scale,opacity] ${timing} group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 group-data-open:scale-100 group-data-open:opacity-100`} />}
    </span>
    <span className="flex items-start justify-between gap-3">
      <h2 className="m-0 font-display text-2xl/tight font-bold text-balance text-ink">{strategy.name}</h2>
      <SeverityBadge severity={strategy.severity} className="shrink-0" />
    </span>
  </Link>;
}
