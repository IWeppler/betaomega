import { dictionaryIcon, dictionarySite } from "../public-data";

// Web app manifest, so a dictionary site can be installed as its own app.
export async function GET(_request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await dictionarySite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const manifest = {
    name: site.name,
    short_name: site.name,
    description: `${site.name}: traductor y diccionario de yhwhnez.`,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "es-AR",
    background_color: "#f7f8f7",
    theme_color: "#f7f8f7",
    icons: [
      { src: dictionaryIcon(site, 192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: dictionaryIcon(site, 512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: dictionaryIcon(site, 512, true), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
