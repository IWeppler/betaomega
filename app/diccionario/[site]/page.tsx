import { notFound } from "next/navigation";
import { DictionaryHome } from "@/modules/dictionary/ui/public";
import { dictionarySite, siteEntries } from "./public-data";

// ISR: rendered on the first visit and kept for an hour, or until the panel saves. See public-data.ts.
export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

export default async function DictionaryPage({ params }: { params: Promise<{ site: string }> }) {
  const site = await dictionarySite(params);
  if (!site) notFound();
  let entries;
  try {
    entries = await siteEntries(site.id);
  } catch (error) {
    console.error("[dictionary] read failed:", error);
    return <p className="mx-auto max-w-5xl px-4 py-14 text-muted" role="alert">No se pudo cargar el diccionario. Intentá de nuevo en unos minutos.</p>;
  }
  return <DictionaryHome siteId={site.id} entries={entries} />;
}
