import { musicIcon, musicSite } from "../public-data";

// Web app manifest, so a music site can be installed as its own app.
export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await musicSite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const manifest = {
    name: site.name,
    short_name: site.name,
    description: `${site.name}: música para escuchar, con su letra.`,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "es-AR",
    background_color: "#0b0b0f",
    theme_color: "#0b0b0f",
    icons: [
      { src: musicIcon(site, 192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: musicIcon(site, 512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: musicIcon(site, 512, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
