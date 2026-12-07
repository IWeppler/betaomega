import { notFound } from "next/navigation";
import { MusicApp } from "@/modules/music/ui/public";
import { musicSite } from "./public-data";

// ISR: rendered on the first visit and kept for an hour, or until the panel saves. See public-data.ts.
export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

export default async function MusicPage({ params }: { params: Promise<{ site: string }> }) {
  const site = await musicSite(params);
  if (!site) notFound();
  // The songs come from the layout's player, so the catalogue is in the page once.
  return <MusicApp siteName={site.name} />;
}
