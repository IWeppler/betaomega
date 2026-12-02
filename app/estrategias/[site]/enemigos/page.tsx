import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { searchKeyOf, strategiesPath } from "@/modules/strategies";
import { StrategiesHome } from "@/modules/strategies/ui/public";
import { siteStrategies, strategySite } from "../public-data";

// ISR: rendered on the first visit and kept for an hour, or until the panel saves. See public-data.ts.
export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

export const metadata: Metadata = { title: "Enemigos estratégicos", alternates: { canonical: strategiesPath } };

export default async function StrategiesPage({ params }: { params: Promise<{ site: string }> }) {
  const site = await strategySite(params);
  if (!site) notFound();
  let strategies;
  try {
    ({ strategies } = await siteStrategies(site));
  } catch (error) {
    console.error("[strategies] read failed:", error);
    return <p className="mx-auto w-full max-w-6xl px-4 py-14 text-muted" role="alert">No se pudieron cargar los enemigos. Probá de nuevo en unos minutos.</p>;
  }
  // Only what the cards and the search use: the description and the examples stay on each strategy's own page.
  const cards = strategies.map(({ id, slug, name, cover, hover, severity, description }) => ({ id, slug, name, cover, hover, severity, searchKey: searchKeyOf({ name, description }) }));
  return <StrategiesHome siteId={site.id} siteName={site.name} strategies={cards} />;
}
