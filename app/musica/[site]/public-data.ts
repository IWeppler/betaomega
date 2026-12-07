import { unstable_cache } from "next/cache";
import { publicCatalog } from "@/modules/music/server";
import type { PublicCatalog } from "@/modules/music";
import { getSite, publicRevalidate, publicTags } from "@/platform/sites/server";
import { appIcon } from "@/shared/lib/static-icons";

// The pages are ISR (one hour): the site is read through a cached, tagged read, and the panel's saves refresh it.
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const cachedSite = unstable_cache(getSite, ["public-music-site", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.sites] });

/** The site of a music route, or undefined when the id is unknown or belongs to another kind of site. */
export async function musicSite(params: Promise<{ site: string }>) {
  const site = await cachedSite((await params).site);
  return site?.kind === "musica" && site.music ? { ...site, music: site.music } : undefined;
}

const emptyCatalog: PublicCatalog = { categories: [], tracks: [], topIds: [] };

/** The published songs (cached, see modules/music/data/listening.ts). Without the tables yet, an empty catalogue: the page says it is on its way. */
export async function musicCatalog(siteId: string): Promise<PublicCatalog> {
  try { return await publicCatalog(siteId); } catch (error) {
    console.error("[music] catalogue read failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return emptyCatalog;
  }
}

/**
 * The site's icon at a size: its pre-rendered logo when it has one (`square` picks the full-bleed version, also Apple's at 180), or the
 * initial drawn by ./icon.
 */
export function musicIcon(site: { music: { icon?: { any: string; maskable: string } } }, size: number, square = false) {
  const icon = site.music.icon;
  return (icon && appIcon(icon, size, square || size === 180)) || `/icon?size=${size}`;
}
