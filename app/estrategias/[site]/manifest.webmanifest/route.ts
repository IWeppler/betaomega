import { strategyIcon, strategySite } from "../public-data";

// Web app manifest, so a strategy site can be installed as its own app (the footer's button).
export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await strategySite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const manifest = {
    name: site.name,
    short_name: site.name,
    description: `${site.name}: guía de solución para los enemigos estratégicos de la vida cotidiana.`,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "es-AR",
    background_color: "#0c0c0e",
    theme_color: "#0c0c0e",
    icons: [
      { src: strategyIcon(site, 192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: strategyIcon(site, 512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: strategyIcon(site, 512, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
