import { ImageResponse } from "next/og";
import { markBars } from "@/modules/music/ui/public";
import { askedIconSize, redirectToStatic } from "@/shared/lib/static-icons";
import { musicIcon, musicSite } from "../public-data";

// Tab, home-screen and installed-app icon of a music site. One with a logo (options.icon, pre-rendered into public/icons/) redirects there;
// the others get the provisional mark (modules/music/ui/logo-mark.tsx): dark equaliser bars on the accent. ?size= 32, 64 (default), 180, 192, 512.
export async function GET(request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await musicSite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const size = askedIconSize(new URL(request.url).searchParams.get("size"));
  const prerendered = musicIcon(site, size);
  if (!prerendered.startsWith("/icon?")) return redirectToStatic(prerendered);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: size * 0.06, background: site.music.accent }}>
      {markBars.map((height, n) => <div key={n} style={{ width: size * 0.094, height: size * 0.667 * height, borderRadius: size, background: "#0b0b0f" }} />)}
    </div>,
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
