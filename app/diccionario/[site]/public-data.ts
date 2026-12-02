import { unstable_cache } from "next/cache";
import { displayWord, isDraft } from "@/modules/dictionary";
import { readEntries } from "@/modules/dictionary/server";
import { getSite, publicRevalidate, publicTags } from "@/platform/sites/server";
import { appIcon } from "@/shared/lib/static-icons";

// The pages are ISR (one hour): the site and its words are read through cached, tagged reads, and the panel's saves refresh them.
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const cachedSite = unstable_cache(getSite, ["public-dictionary-site", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.sites] });

/** The site of a dictionary route, or undefined when the id is unknown or belongs to another kind of site. */
export async function dictionarySite(params: Promise<{ site: string }>) {
  const site = await cachedSite((await params).site);
  return site?.kind === "diccionario" && site.dictionary ? { ...site, dictionary: site.dictionary } : undefined;
}

/**
 * The site's icon at a size: its pre-rendered logo when it has one (`square` picks the full-bleed version, also Apple's at 180), or the
 * initial drawn by ./icon.
 */
export function dictionaryIcon(site: { dictionary: { icon?: { any: string; maskable: string } } }, size: number, square = false) {
  const icon = site.dictionary.icon;
  return (icon && appIcon(icon, size, square || size === 180)) || `/icon?size=${size}`;
}

/**
 * Only what the public page shows of each word (no revision), and no drafts: a meaning without its word in yhwhnez stays in the panel. Each word
 * reads with only its first letter in capitals, whatever case it was loaded in.
 */
async function publicEntries(siteId: string) {
  return (await readEntries(siteId)).filter(entry => !isDraft(entry)).map(({ id, word, meaning, kind, note }) => ({ id, word: displayWord(word), meaning, kind, note }));
}
export const siteEntries = unstable_cache(publicEntries, ["public-dictionary-entries", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.dictionary] });
