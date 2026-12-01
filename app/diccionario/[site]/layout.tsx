import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Atkinson_Hyperlegible, Fraunces } from "next/font/google";
import { SiteFrame } from "@/modules/dictionary/ui/public";
import { dictionaryIcon, dictionarySite } from "./public-data";
import "@/app/globals.css";

// Fraunces for the titles, with the air of a printed dictionary; Atkinson Hyperlegible for reading, also the words themselves.
const display = Fraunces({ subsets: ["latin"], weight: ["600"], display: "swap", variable: "--font-dictionary-display" });
const text = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-dictionary-text" });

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
  // The accent comes from the site's options (sites.options), like the other kinds'.
  return <div data-theme="diccionario" className={`${display.variable} ${text.variable} flex min-h-dvh flex-col bg-bg font-text text-ink`} style={{ "--color-accent": site.dictionary.accent } as CSSProperties}>
    <SiteFrame siteName={site.name} icon={site.dictionary.icon ? dictionaryIcon(site, 64) : undefined}>{children}</SiteFrame>
  </div>;
}
