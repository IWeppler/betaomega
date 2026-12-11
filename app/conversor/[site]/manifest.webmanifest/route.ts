import { activeFrequencySite, background, description } from "../public-data";

export async function GET(_request: Request, { params }: { params: Promise<{ site: string }> }) {
  const site = await activeFrequencySite(params);
  if (!site) return new Response("No encontrado", { status: 404 });
  return Response.json({
    name: site.name,
    short_name: site.name,
    description,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "es-AR",
    background_color: background,
    theme_color: background,
    icons: [192, 512].map(size => ({ src: `/icon?size=${size}`, sizes: `${size}x${size}`, type: "image/png", purpose: "any maskable" })),
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
