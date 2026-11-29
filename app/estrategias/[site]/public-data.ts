import { unstable_cache } from "next/cache";
import { publicStrategies } from "@/modules/strategies/server";
import { getSite, publicRevalidate, publicTags } from "@/platform/sites/server";

// The pages are ISR (one hour): the site and its strategies are read through cached, tagged reads, and the panel's saves refresh them.
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const cachedSite = unstable_cache(getSite, ["public-strategy-site", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.sites] });

/** The site of a strategy route, or undefined when the id is unknown or belongs to another kind of site. */
export async function strategySite(params: Promise<{ site: string }>) {
  const site = await cachedSite((await params).site);
  return site?.kind === "estrategias" && site.strategies ? { ...site, strategies: site.strategies } : undefined;
}

export const siteStrategies = (site: { id: string; strategies: { solutionSite: string } }) => publicStrategies(site.id, site.strategies.solutionSite);

/** The site's icon at a size, drawn by ./icon (no logo yet). */
export const strategyIcon = (size: number) => `/icon?size=${size}`;
