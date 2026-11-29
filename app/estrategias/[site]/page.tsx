import { notFound } from "next/navigation";
import { StrategiesLanding } from "@/modules/strategies/ui/public";
import { strategySite } from "./public-data";

// The home page only opens the site: title, motto and the button to the strategies (./enemigos). ISR like the rest, see public-data.ts.
export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

export default async function StrategiesHomePage({ params }: { params: Promise<{ site: string }> }) {
  const site = await strategySite(params);
  if (!site) notFound();
  return <StrategiesLanding siteName={site.name} />;
}
