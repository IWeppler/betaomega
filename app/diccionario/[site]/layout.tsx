import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Google_Sans, Oswald } from "next/font/google";
import { SiteFrame } from "@/modules/dictionary/ui/public";
import { ParallaxBackdrop } from "@/shared/ui/parallax-backdrop";
import { dictionaryIcon, dictionarySite } from "./public-data";
import "@/app/globals.css";

// Google Sans for everything, titles and reading (the owner's choice): latin-ext as well, for the letters of yhwhnez (ā, ŏ, ǵ…).
// Next has no fallback metrics for Google Sans yet, so it does not try to adjust the fallback (it would only warn).
const sans = Google_Sans({ subsets: ["latin", "latin-ext"], weight: "variable", display: "swap", adjustFontFallback: false, variable: "--font-dictionary-text" });
// Oswald, tall and condensed, only for the yhwhnez words of the dictionary: white with a thick black outline, like poster captions.
const word = Oswald({ subsets: ["latin", "latin-ext"], weight: "700", display: "swap", variable: "--font-dictionary-word" });

type Props = { params: Promise<{ site: string }> };

const describe = (name: string) => `${name}: traductor y diccionario de yhwhnez, desde el español y otros idiomas.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await dictionarySite(params);
  if (!site) return {};
  const images = site.dictionary.og ? [{ url: site.dictionary.og, width: 1200, height: 630, alt: site.name }] : undefined;
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: `%s | ${site.name}` },
    description: describe(site.name),
    alternates: { canonical: "/" },
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: dictionaryIcon(site, 32), sizes: "32x32", type: "image/png" }, { url: dictionaryIcon(site, 192), sizes: "192x192", type: "image/png" }], apple: dictionaryIcon(site, 180) },
    appleWebApp: { capable: true, title: site.name },
    openGraph: { title: site.name, description: describe(site.name), siteName: site.name, locale: "es_AR", type: "website", url: "/", images },
    twitter: { card: images ? "summary_large_image" : "summary", title: site.name, description: describe(site.name), images },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f8f7" };

export default async function DictionarySiteLayout({ children, params }: Props & { children: React.ReactNode }) {
  const site = await dictionarySite(params);
  if (!site) notFound();
  // The accent comes from the site's options (sites.options), like the other kinds'. `isolate` keeps the backdrop (z -10) above this ground.
  return <div data-theme="diccionario" className={`${sans.variable} ${word.variable} isolate flex min-h-dvh flex-col bg-bg font-text text-ink`} style={{ "--color-accent": site.dictionary.accent } as CSSProperties}>
    {/* The halo and the «I» stay in view however the screen crops the picture. */}
    {site.dictionary.backdrop && <ParallaxBackdrop src={site.dictionary.backdrop} depth={site.dictionary.backdropDepth} focus={{ x: 0.5, y: 0.2 }} imageClassName="object-[50%_20%]" veilClassName="" />}
    <SiteFrame siteName={site.name} icon={site.dictionary.icon ? dictionaryIcon(site, 64) : undefined}>{children}</SiteFrame>
  </div>;
}
