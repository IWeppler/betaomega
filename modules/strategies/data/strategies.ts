import "server-only";
import { unstable_cache } from "next/cache";
import { siteDocument } from "@/platform/db";
import { listPublishedProducts, readProducts } from "@/platform/products/server";
import { getSite, publicRevalidate, publicTags } from "@/platform/sites/server";
import { cleanStrategyList, publishedStrategies, stampPublished, type Solution, type Strategy, type StrategyList } from "../domain/strategy";

// The list is the `strategies:<site>` document of app_data. The public pages read it through a cache of the public window; the panel's saves
// invalidate it (api/strategies.ts), and a change made straight in the base shows within the hour.

/** Thrown when somebody saved the list after it was read. */
export class StrategyConflictError extends Error {}

export async function readStrategies(siteId: string): Promise<StrategyList> {
  const data = await siteDocument("strategies", siteId).read();
  return data === null ? { revision: 0, strategies: [] } : cleanStrategyList(data);
}

/**
 * Saves the whole list. The last save wins: if somebody saved after the panel read the list, it is written over the stored version anyway and
 * `overwrote` says so, so the panel can warn. Publication dates come from what is stored, never from the panel.
 */
export async function saveStrategies(siteId: string, value: unknown): Promise<StrategyList & { overwrote: boolean }> {
  const sent = cleanStrategyList(value);
  // A few tries: another save may land between the read and the write.
  for (let attempt = 0; attempt < 3; attempt++) {
    const stored = await readStrategies(siteId);
    const next = { ...sent, strategies: stampPublished(stored.strategies, sent.strategies, new Date()), revision: stored.revision + 1 };
    if (await siteDocument("strategies", siteId).save(next, stored.revision)) return { ...next, overwrote: stored.revision !== sent.revision };
  }
  throw new StrategyConflictError("Otras personas están guardando cambios en este momento. Probá de nuevo.");
}

/**
 * The voces sagradas of the solution site, with only what a link needs. The public site gets the published ones; the panel (`drafts`) gets them
 * all with their state, so a strategy that points at a voice still in draft shows its psalm. None when that site is not a product site.
 */
export async function readSolutions(solutionSite: string, drafts = false): Promise<{ siteName: string; siteUrl: string; solutions: Solution[] } | null> {
  const site = await getSite(solutionSite);
  if (site?.kind !== "productos") return null;
  const products = drafts ? (await readProducts(site)).products : await listPublishedProducts(site);
  return { siteName: site.name, siteUrl: site.url, solutions: products.map(({ id, name, slug, published }) => ({ id, name, slug, published })) };
}

const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const cachedStrategies = unstable_cache(async (siteId: string) => publishedStrategies((await readStrategies(siteId)).strategies),
  ["public-strategies", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.strategies] });
// Yakuchil's saves do not refresh this: a voice hidden there keeps its link here for up to the public window.
const cachedSolutions = unstable_cache((solutionSite: string) => readSolutions(solutionSite), ["public-strategy-solutions", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.strategies] });

export type PublicStrategies = { strategies: Strategy[]; solutions: Solution[]; solutionSite: { name: string; url: string } | null };

/**
 * What the public site shows: the published strategies and the voices they link to. The voices are optional: if they cannot be read, the
 * strategies are shown without the link to their solution, with a warning in the log.
 */
export async function publicStrategies(siteId: string, solutionSite: string): Promise<PublicStrategies> {
  const [strategies, solutions] = await Promise.all([
    cachedStrategies(siteId),
    cachedSolutions(solutionSite).catch(error => {
      console.warn(`[strategies] no se pudieron leer las soluciones de ${solutionSite}:`, error instanceof Error ? error.message : error);
      return null;
    }),
  ]);
  return { strategies, solutions: solutions?.solutions ?? [], solutionSite: solutions ? { name: solutions.siteName, url: solutions.siteUrl } : null };
}

/** Whether a strategy is published on the site, from the same cached list as the public pages. */
export async function isPublishedStrategy(siteId: string, strategyId: string) {
  return (await cachedStrategies(siteId)).some(strategy => strategy.id === strategyId);
}
