import { ImageResponse } from "next/og";
import { askedIconSize, redirectToStatic } from "@/shared/lib/static-icons";
import { strategyIcon, strategySite } from "../public-data";

// Tab, home-screen and installed-app icon of a strategy site. One with a logo (options.icon, pre-rendered into public/icons/) redirects there;
// the others get their initial in white on the dark ground with a bar of the accent. That square fills the whole icon, so it also serves as
// the maskable one for Android and as Apple's. ?size= 32, 64 (default), 180, 192, 512.
export async function GET(request: Request, context: { params: Promise<{ site: string }> }) {
  const site = await strategySite(context.params);
  if (!site) return new Response("No encontrado", { status: 404 });
  const size = askedIconSize(new URL(request.url).searchParams.get("size"));
  const prerendered = strategyIcon(site, size);
  if (!prerendered.startsWith("/icon?")) return redirectToStatic(prerendered);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0c0c0e", color: "#f4f4f5", fontSize: size * 0.56, fontWeight: 700, lineHeight: 1 }}>
      {site.name.slice(0, 1).toUpperCase()}
      <div style={{ width: size * 0.36, height: Math.max(2, size * 0.05), marginTop: size * 0.04, background: site.strategies.accent }} />
    </div>,
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
