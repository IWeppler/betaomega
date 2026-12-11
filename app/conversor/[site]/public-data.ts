import { unstable_cache } from "next/cache";
import { getSite, publicRevalidate, publicTags } from "@/platform/sites/server";

async function readFrequencySite(id: string) {
  const site = await getSite(id);
  return site?.kind === "conversor" ? site : undefined;
}

const cachedSite = unstable_cache(readFrequencySite, ["public-frequency-site", process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""], {
  revalidate: publicRevalidate,
  tags: [publicTags.sites],
});

export async function frequencySite(params: Promise<{ site: string }>) {
  return cachedSite((await params).site);
}

export async function activeFrequencySite(params: Promise<{ site: string }>) {
  return readFrequencySite((await params).site);
}

export const description = "Convertí porcentajes entre 144 frecuencias.";
export const background = "#f5f6f1";
