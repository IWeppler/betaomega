import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { excerptOf, neighborsOf, solutionsOf, type Strategy } from "@/modules/strategies";
import { StrategyDetail } from "@/modules/strategies/ui/public";
import { siteStrategies, strategySite } from "../public-data";

type Props = { params: Promise<{ site: string; slug: string }> };

export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

async function find(params: Props["params"]) {
  const site = await strategySite(params);
  if (!site) return null;
  const { slug } = await params;
  const data = await siteStrategies(site);
  const strategy = data.strategies.find(s => s.slug === slug);
  if (!strategy) return null;
  // Only the address and the name of the neighbours travel to the page, not their whole texts.
  const near = neighborsOf(data.strategies, slug);
  const brief = (s: Strategy | null) => (s ? { slug: s.slug, name: s.name } : null);
  return { site, strategy, solutions: solutionsOf(strategy, data.solutions), solutionSite: data.solutionSite, previous: brief(near.previous), next: brief(near.next) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params);
  if (!found) return {};
  const { site, strategy } = found;
  const description = excerptOf(strategy.description, 160);
  // The strategy's cover, or else the site's card: a page's openGraph replaces the layout's whole, images included.
  const images = strategy.cover ? [{ url: strategy.cover }] : site.strategies.og ? [{ url: site.strategies.og, width: 1200, height: 630, alt: site.name }] : undefined;
  return {
    title: strategy.name,
    description,
    alternates: { canonical: `/${strategy.slug}` },
    openGraph: { title: strategy.name, description, url: `/${strategy.slug}`, images },
  };
}

export default async function StrategyPage({ params }: Props) {
  const found = await find(params);
  if (!found) notFound();
  return <StrategyDetail {...found} siteId={found.site.id} />;
}
