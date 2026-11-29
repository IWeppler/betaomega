import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Atkinson_Hyperlegible, Space_Grotesk } from "next/font/google";
import { ParallaxBackdrop, SiteFrame } from "@/modules/strategies/ui/public";
import { strategyIcon, strategySite } from "./public-data";
import "@/app/globals.css";

// Space Grotesk for the names, with a mechanical air that suits algorithms; Atkinson Hyperlegible for reading.
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], display: "swap", variable: "--font-strategy-display" });
const text = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-strategy-text" });

type Props = { params: Promise<{ site: string }> };

const describe = (name: string) => `${name}: guía de solución para los enemigos estratégicos de la vida cotidiana.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await strategySite(params);
  if (!site) return {};
  const images = site.strategies.og ? [{ url: site.strategies.og, width: 1200, height: 630, alt: site.name }] : undefined;
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: `%s | ${site.name}` },
    description: describe(site.name),
    alternates: { canonical: "/" },
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: strategyIcon(site, 32), sizes: "32x32", type: "image/png" }, { url: strategyIcon(site, 192), sizes: "192x192", type: "image/png" }], apple: strategyIcon(site, 180) },
    appleWebApp: { capable: true, title: site.name, statusBarStyle: "black" },
    openGraph: { title: site.name, description: describe(site.name), siteName: site.name, locale: "es_AR", type: "website", url: "/", images },
    twitter: { card: images ? "summary_large_image" : "summary", title: site.name, description: describe(site.name), images },
  };
}
const scrollbar = [
  "[html:has(&)]:[color-scheme:dark] [html:has(&)]:[scrollbar-width:thin] [html:has(&)]:[scrollbar-color:#3f3f46_#0c0c0e]",
  "[html:has(&)::-webkit-scrollbar]:w-1.5 [html:has(&)::-webkit-scrollbar]:bg-[#0c0c0e]",
  "[html:has(&)::-webkit-scrollbar-thumb]:rounded-full [html:has(&)::-webkit-scrollbar-thumb]:bg-[#3f3f46] [html:has(&)::-webkit-scrollbar-thumb:hover]:bg-[#52525b]",
].join(" ");

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0c0c0e" };

export default async function StrategySiteLayout({ children, params }: Props & { children: React.ReactNode }) {
  const site = await strategySite(params);
  if (!site) notFound();
  // The accent comes from the site's options (sites.options), like the product sites'. `isolate` keeps the backdrop (z -10) above this ground.
  // A column at least one screen tall, so the home page and the footer fit in exactly one (SiteFrame's main grows). The page's scrollbar
  // belongs to <html>, so `[html:has(&)]` darkens and thins it: scrollbar-* for Chrome and Firefox, ::-webkit-scrollbar for Safari.
  return <div data-theme="estrategias" className={`${display.variable} ${text.variable} ${scrollbar} isolate flex min-h-dvh flex-col bg-bg font-text text-ink`} style={{ "--color-accent": site.strategies.accent } as CSSProperties}>
    {site.strategies.backdrop && <ParallaxBackdrop src={site.strategies.backdrop} />}
    <SiteFrame siteName={site.name}>{children}</SiteFrame>
  </div>;
}
