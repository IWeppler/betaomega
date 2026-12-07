import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { MusicSite } from "@/modules/music/ui/public";
import { musicCatalog, musicIcon, musicSite } from "./public-data";
import "@/app/globals.css";

type Props = { params: Promise<{ site: string }> };

const describe = (name: string) => `${name}: música para escuchar, con su letra.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await musicSite(params);
  if (!site) return {};
  const images = site.music.og ? [{ url: site.music.og, width: 1200, height: 630, alt: site.name }] : undefined;
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: `%s | ${site.name}` },
    description: describe(site.name),
    alternates: { canonical: "/" },
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: musicIcon(site, 32), sizes: "32x32", type: "image/png" }, { url: musicIcon(site, 192), sizes: "192x192", type: "image/png" }], apple: musicIcon(site, 180) },
    appleWebApp: { capable: true, title: site.name, statusBarStyle: "black-translucent" },
    openGraph: { title: site.name, description: describe(site.name), siteName: site.name, locale: "es_AR", type: "website", url: "/", images },
    twitter: { card: images ? "summary_large_image" : "summary", title: site.name, description: describe(site.name), images },
  };
}
// viewportFit cover: the player's bar sits on the phone's bottom edge, kept clear with the safe-area insets.
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0b0f", viewportFit: "cover" };

export default async function MusicSiteLayout({ children, params }: Props & { children: React.ReactNode }) {
  const site = await musicSite(params);
  if (!site) notFound();
  // The accent comes from the site's options (sites.options), like the other kinds'. The catalogue feeds the player, which lives here.
  return <MusicSite siteId={site.id} siteName={site.name} accent={site.music.accent} icon={site.music.icon ? musicIcon(site, 64) : undefined} catalog={await musicCatalog(site.id)}>
    {children}
  </MusicSite>;
}
