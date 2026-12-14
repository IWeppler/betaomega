import "server-only";

// Facade over the live site registry, which reads the database.
export { getPanelSite, getSite, getSiteForHost, listSites } from "@/lib/site-registry";
// Every site with the inactive ones, and turning one on or off: only behind an administrator's session (the panel's Aplicaciones).
export { listPanelSites, setSiteSwitches } from "@/lib/site-registry";
export type { SiteSwitches } from "@/lib/site-registry";
// Public ISR window and cache tags; the panel's writes call refreshPublic.
export { publicRevalidate, publicTags, refreshPublic, refreshPublicPage } from "./public-cache";
