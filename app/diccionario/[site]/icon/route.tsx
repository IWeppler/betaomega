import { ImageResponse } from "next/og";
import { askedIconSize, redirectToStatic } from "@/shared/lib/static-icons";
import { dictionaryIcon, dictionarySite } from "../public-data";

// Tab, home-screen and installed-app icon of a dictionary site. One with a logo (options.icon, pre-rendered into public/icons/) redirects
// there; the others get their initial in white on the accent. ?size= 32, 64 (default), 180, 192, 512.
export async function GET(request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await dictionarySite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const size = askedIconSize(new URL(request.url).searchParams.get("size"));
  const prerendered = dictionaryIcon(site, size);
  if (!prerendered.startsWith("/icon?")) return redirectToStatic(prerendered);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: site.dictionary.accent, color: "#ffffff", fontSize: size * 0.56, fontWeight: 700, lineHeight: 1 }}>
      {site.name.slice(0, 1).toUpperCase()}
    </div>,
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
