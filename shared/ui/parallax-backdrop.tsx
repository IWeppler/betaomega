"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { DepthPicture } from "./depth-picture";

// How much slower than the page the picture moves: 0.25 means it travels a quarter of the scroll. The layer is taller than the screen by
// `overflow` so the movement never shows its edge before it stops at the bottom.
const speed = 0.25;

/**
 * A site's picture behind every page (Katawmgil, Iqusion), fixed to the screen and moving slower than the content as the page scrolls (parallax). A dark veil
 * on top keeps the text readable. Decorative, so hidden from screen readers; still for people who ask for reduced motion. It only sets a
 * transform on the layer inside a requestAnimationFrame, so scrolling never re-renders React nor triggers layout.
 */
export function ParallaxBackdrop({ src, depth, focus = { x: 0.7, y: 0 }, imageClassName = "object-[70%_top]", veilClassName = "from-bg/55 via-bg/75 to-bg/90" }: {
  src: string;
  /** Depth map of the picture (shared/ui/depth-picture.tsx): with it, the picture also sways in depth. */
  depth?: string;
  /** The same anchor as `imageClassName`, 0–1 on each axis, for the depth picture, which crops itself. */
  focus?: { x: number; y: number };
  /** The veil's gradient stops over the picture: stronger on a dark theme, lighter on a light one so the picture still shows. Empty: no veil. */
  veilClassName?: string;
  /** Which part of the picture stays in view when the screen crops it: an `object-position` utility. */
  imageClassName?: string;
}) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = layer.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!element) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      // Stop once the extra height is used up, so the bottom edge never comes into view on a long page.
      const room = element.offsetHeight - window.innerHeight;
      const offset = still.matches ? 0 : Math.min(window.scrollY * speed, room);
      element.style.transform = `translate3d(0, ${-offset}px, 0)`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(place); };
    place();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    still.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      still.removeEventListener("change", schedule);
    };
  }, []);
  return <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <div ref={layer} className="absolute inset-x-0 top-0 h-[150lvh] will-change-transform">
      <Image src={src} alt="" fill priority sizes="100vw" quality={70} className={`object-cover ${imageClassName}`} />
      {depth && <DepthPicture src={src} depth={depth} focus={focus} />}
    </div>
    {veilClassName && <div className={`absolute inset-0 bg-linear-to-b ${veilClassName}`} />}
  </div>;
}
