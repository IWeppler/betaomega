import { strategiesPath } from "@/modules/strategies";
import { publicStrategies } from "@/modules/strategies/server";
import { getSite } from "@/platform/sites/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await getSite((await context.params).site);
  if (site?.kind !== "estrategias" || !site.strategies) return new Response("Not found", { status: 404 });
  const { strategies } = await publicStrategies(site.id, site.strategies.solutionSite).catch(() => ({ strategies: [] }));
  const urls = ["/", strategiesPath, ...strategies.map(s => `/${s.slug}`)].map(path => `  <url><loc>${site.url}${path}</loc></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
