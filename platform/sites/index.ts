// Client-safe facade over the site types. The seed list stays out on purpose: client components receive what they need from the server.
export { hasPreview, previewKinds, siteKindLabels, siteKinds } from "@/lib/sites";
export type { DictionarySiteOptions, MusicSiteOptions, ProductSiteOptions, Site, SiteKind, StrategySiteOptions } from "@/lib/sites";
