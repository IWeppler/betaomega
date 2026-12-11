import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { FrequencySite } from "@/modules/frequencies/ui/public";
import { background, description, frequencySite } from "./public-data";
import "@/app/globals.css";

type Props = { params: Promise<{ site: string }> };

export function generateStaticParams() { return []; }
export const revalidate = 3600;
export const viewport: Viewport = { themeColor: background };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await frequencySite(params);
  if (!site) return {};
  return {
    metadataBase: new URL(site.url),
    title: `${site.name} · Conversor de frecuencias`,
    description,
    alternates: { canonical: "/" },
    manifest: "/manifest.webmanifest",
    icons: { icon: "/icon?size=32", apple: "/icon?size=180" },
    openGraph: { title: site.name, description, siteName: site.name, locale: "es_AR", type: "website", url: "/" },
  };
}

export default async function FrequencyPage({ params }: Props) {
  const site = await frequencySite(params);
  if (!site) notFound();
  return <FrequencySite siteName={site.name} icon={site.panelIcon} />;
}
