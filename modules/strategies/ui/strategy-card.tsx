import Image from "next/image";
import Link from "next/link";
import type { Strategy } from "../domain/strategy";
import { SeverityBadge } from "./severity-badge";

/** What a card needs of a strategy: its pictures, name and severity, and the key the search looks in. The rest is on its own page. */
export type StrategyCardData = Pick<Strategy, "id" | "slug" | "name" | "cover" | "hover" | "severity"> & { searchKey: string };

/**
 * A strategy in the grid, the whole card one link. Under the pointer, or with the keyboard's focus, the cover slowly gives way to the second
 * picture: the cover fades and grows by a hair while the second settles from a little larger to its place.
 * On a touch screen there is no hover: both pictures are on the strategy's own page.
 */
export function StrategyCard({ strategy, priority = false }: { strategy: StrategyCardData; priority?: boolean }) {
  const sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
  return <Link href={`/${strategy.slug}`} className="group grid content-start gap-3 no-underline">
    <span className="relative block aspect-4/5 overflow-hidden bg-sunken">
      {strategy.cover && <Image src={strategy.cover} alt="" fill sizes={sizes} unoptimized priority={priority}
        className={`object-cover transition-[scale,opacity] duration-1200 ease-standard group-hover:scale-103 group-focus-visible:scale-103 motion-reduce:transition-none ${strategy.hover ? "group-hover:opacity-0 group-focus-visible:opacity-0" : ""}`} />}
      {strategy.hover && <Image src={strategy.hover} alt="" fill sizes={sizes} unoptimized
        className="scale-106 object-cover opacity-0 transition-[scale,opacity] duration-1200 ease-standard group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />}
    </span>
    <span className="grid gap-1">
      <SeverityBadge severity={strategy.severity} />
      <h2 className="m-0 font-display text-2xl/tight font-bold text-balance text-ink">{strategy.name}</h2>
    </span>
  </Link>;
}
