import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Atkinson_Hyperlegible, Space_Grotesk } from "next/font/google";
import { SiteFrame } from "@/modules/strategies/ui/public";
import { strategySite } from "./public-data";
import "@/app/globals.css";

// Space Grotesk for the names, with a mechanical air that suits algorithms; Atkinson Hyperlegible for reading.
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], display: "swap", variable: "--font-strategy-display" });
const text = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-strategy-text" });

type Props = { params: Promise<{ site: string }> };

const describe = (name: string) => `${name}: las estrategias que seguimos cuando hacemos las cosas mal, y la voz sagrada que resuelve cada una.`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await strategySite(params);
  if (!site) return {};
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: `%s | ${site.name}` },
    description: describe(site.name),
    alternates: { canonical: "/" },
    openGraph: { title: site.name, description: describe(site.name), siteName: site.name, locale: "es_AR", type: "website", url: "/" },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf9f7" };

export default async function StrategySiteLayout({ children, params }: Props & { children: React.ReactNode }) {
  const site = await strategySite(params);
  if (!site) notFound();
  // The accent comes from the site's options (sites.options), like the product sites'.
  return <div data-theme="estrategias" className={`${display.variable} ${text.variable} min-h-dvh bg-bg font-text text-ink`} style={{ "--color-accent": site.strategies.accent } as CSSProperties}>
    <SiteFrame siteName={site.name}>{children}</SiteFrame>
  </div>;
}
