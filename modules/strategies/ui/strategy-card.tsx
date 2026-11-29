import Image from "next/image";
import Link from "next/link";
import type { Strategy } from "../domain/strategy";
import { SeverityBadge } from "./severity-badge";

/** What a card needs of a strategy: the start of its description, already cut on the server; the rest and the examples are on its own page. */
export type StrategyCardData = Pick<Strategy, "id" | "slug" | "name" | "cover" | "hover" | "severity"> & { excerpt: string };

/**
 * A strategy in the grid, the whole card one link. Under the pointer, or with the keyboard's focus, the cover fades into the second picture.
 * On a touch screen there is no hover: both pictures are on the strategy's own page.
 */
export function StrategyCard({ strategy, priority = false }: { strategy: StrategyCardData; priority?: boolean }) {
  const sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
  return <Link href={`/${strategy.slug}`} className="group grid content-start gap-3 rounded-card no-underline">
    <span className="relative block aspect-4/5 overflow-hidden rounded-card bg-sunken">
      {strategy.cover && <Image src={strategy.cover} alt="" fill sizes={sizes} unoptimized priority={priority} className="object-cover" />}
      {strategy.hover && <Image src={strategy.hover} alt="" fill sizes={sizes} unoptimized
        className="object-cover opacity-0 transition-opacity duration-500 ease-standard group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />}
    </span>
    <span className="grid gap-1">
      <SeverityBadge severity={strategy.severity} />
      <h2 className="m-0 font-display text-2xl/tight font-bold text-balance text-ink decoration-accent decoration-2 underline-offset-4 group-hover:underline">{strategy.name}</h2>
      <span className="line-clamp-3 text-muted">{strategy.excerpt}</span>
    </span>
  </Link>;
}
