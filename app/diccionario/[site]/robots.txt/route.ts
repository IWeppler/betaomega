import { getSite } from "@/platform/sites/server";

export const dynamic = "force-dynamic";

// No sitemap yet: the home page is the only page until the dictionary has words.
export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await getSite((await context.params).site);
  if (site?.kind !== "diccionario") return new Response("Not found", { status: 404 });
  return new Response("User-agent: *\nAllow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
