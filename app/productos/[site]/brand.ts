import { cache } from "react";
import { listPublishedProducts } from "@/lib/product-store";
import { defaultDonation, effectiveSettings } from "@/lib/site-settings";
import { readSiteSettings } from "@/lib/site-store";
import { getSite } from "@/lib/site-registry";
import type { Site } from "@/lib/sites";
import { appIcon, type IconSize } from "@/shared/lib/static-icons";

/** The site of a product route, or undefined when the id is unknown or belongs to another kind of site. */
// eslint-disable-next-line no-restricted-imports -- Compose the shared frequency catalog with the public water list.
import { frequencyNumberForName } from "@/modules/frequencies";

export const productSite = async (params: Promise<{ site: string }>) => {
  const site = await getSite((await params).site);
  return site?.kind === "productos" ? site : undefined;
};

/** One read per request, shared by generateMetadata and the page. */
export const getProducts = cache(async (site: Site) => {
  const products = await listPublishedProducts(site);
  if (!site.products?.waterDetails) return products;
  return products.map(product => {
    const number = frequencyNumberForName(product.name);
    return number === undefined ? product : { ...product, waterFrequency: String(number) };
  });
});

/**
 * The donation link or alias set in the panel (or the default one) and the YouTube channel. If the read fails, the site keeps working with the
 * default donation and no channel.
 */
export const getSiteLinks = cache(async (siteId: string): Promise<{ donation: string; youtube: string }> => {
  try {
    const { donation, youtube } = effectiveSettings(await readSiteSettings(siteId));
    return { donation, youtube };
  } catch (error) {
    console.warn("[productos] no se pudieron leer los datos del sitio:", error);
    return { donation: defaultDonation, youtube: "" };
  }
});

/**
 * The site's icon: the pre-rendered file (public/icons/) when its icon files are in scripts/generate-icons.mjs, otherwise /icon, which draws it.
 * The Apple icon (180) has no transparency, iOS rounds it itself, so it uses the square version too.
 */
export function productIcon(site: Site, size: IconSize, maskable = false) {
  const icon = site.products?.icon;
  return (icon && appIcon(icon, size, maskable || size === 180)) || `/icon?size=${size}${maskable ? "&maskable=1" : ""}`;
}

export const productSearchDescription = (options: NonNullable<Site["products"]>) =>
  `Buscá ${options.items.many} por nombre o ${options.keywordsLabel?.toLowerCase() ?? "para qué sirve"}.`;

export const siteDescription = (site: Site) => site.products ? `${site.name}. ${productSearchDescription(site.products)}` : site.name;
