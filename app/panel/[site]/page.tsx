import { notFound } from "next/navigation";
import { getPanelSite } from "@/lib/site-registry";
import { DictionarySummary } from "@/modules/dictionary/ui";
import { MusicSummary } from "@/modules/music/ui";
import { SaunaSummary } from "@/modules/sauna/ui";
import { StrategiesSummary } from "@/modules/strategies/ui";
import { FrequencySummary } from "@/modules/frequencies/ui";
import { HerbSummary } from "./herb-summary";
import { ProductSummary } from "./product-summary";
import { RecipeSummary } from "./recipe-summary";

// The summary depends on the kind of site; the layout already checked the session.
export default async function SummaryPage({ params }: { params: Promise<{ site: string }> }) {
  const site = await getPanelSite((await params).site);
  if (!site) notFound();
  if (site.kind === "sauna") return <SaunaSummary />;
  if (site.kind === "estrategias") return <StrategiesSummary />;
  if (site.kind === "diccionario") return <DictionarySummary />;
  if (site.kind === "musica") return <MusicSummary />;
  if (site.kind === "conversor") return <FrequencySummary siteId={site.id} />;
  if (site.kind === "productos") return <ProductSummary />;
  return site.kind === "recetas" ? <RecipeSummary /> : <HerbSummary />;
}
