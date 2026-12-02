// Client-safe facade over the site types. The seed list stays out on purpose: client components receive what they need from the server.
export { siteKindLabels, siteKinds } from "@/lib/sites";
export type { DictionarySiteOptions, ProductSiteOptions, Site, SiteKind, StrategySiteOptions } from "@/lib/sites";
