import { getSite } from "@/platform/sites/server";

export const dynamic = "force-dynamic";

// No sitemap yet: the home page is the only page until the songs are published (phase M1, step 3).
export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await getSite((await context.params).site);
  if (site?.kind !== "musica") return new Response("Not found", { status: 404 });
  return new Response("User-agent: *\nAllow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
