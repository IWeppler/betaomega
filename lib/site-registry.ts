import { appPanelIcons, configuredSites, type DictionarySiteOptions, findIn, type MusicSiteOptions, purificationProductOptions, seedSites, siteForHostIn, siteKinds, type ProductSiteOptions, type Site, type SiteKind, type StrategySiteOptions } from "./sites.ts";
import { supabase, SupabaseError } from "./supabase.ts";

// Server-only reads of the `sites` and `site_domains` tables (supabase/schema.sql). The sites never depend on the database being up:
// when the tables are missing, empty or unreachable, the seed in lib/sites.ts is served instead.

export type SiteRow = {
  id: string; kind: string; name: string; url: string; catalog_key: string | null; panel_icon: string | null;
  options: Record<string, unknown> | null; site_domains: { domain: string }[] | null; active?: boolean; listed?: boolean; position?: number;
};

const isKind = (kind: string): kind is SiteKind => (siteKinds as readonly string[]).includes(kind);

/** A site from its row, or undefined when its kind is not one this code knows (a row added for a newer deploy). */
export function siteFromRow(row: SiteRow): Site | undefined {
  if (!isKind(row.kind)) return undefined;
  const panelIcon = appPanelIcons.get(row.id) ?? row.panel_icon;
  return {
    id: row.id, kind: row.kind, name: row.name, url: row.url,
    domains: (row.site_domains ?? []).map(d => d.domain),
    ...(row.catalog_key ? { catalogKey: row.catalog_key } : {}),
    ...(panelIcon ? { panelIcon } : {}),
    // Existing Purificación rows can still carry the original field labels.
    ...(row.kind === "productos" ? { products: row.id === "purificacion"
      ? { ...row.options as ProductSiteOptions, ...purificationProductOptions }
      : row.options as ProductSiteOptions } : {}),
    ...(row.kind === "estrategias" ? { strategies: row.options as StrategySiteOptions } : {}),
    ...(row.kind === "diccionario" ? { dictionary: row.options as DictionarySiteOptions } : {}),
    ...(row.kind === "musica" ? { music: row.options as MusicSiteOptions } : {}),
    // Before schema.sql adds the column, the seed says which sites stay off the apps page (pattern 3: degrade, do not fall).
    ...(row.listed === false || (row.listed === undefined && findIn(seedSites, row.id)?.unlisted) ? { unlisted: true as const } : {}),
    ...(row.active === false ? { inactive: true as const } : {}),
  };
}

export function resolveSiteRegistry(rows: SiteRow[]): Site[] {
  const owners = new Map(rows.flatMap(row => (row.site_domains ?? []).map(({ domain }) => [domain, row.id] as const)));
  const storedIds = new Set(rows.map(row => row.id));
  const stored = rows.flatMap(row => {
    const site = siteFromRow(row);
    if (!site) return [];
    const config = configuredSites.find(entry => entry.id === site.id && entry.kind === site.kind);
    if (config) {
      const available = config.domains.filter(domain => !owners.has(domain) || owners.get(domain) === site.id);
      site.domains = [...new Set([...site.domains, ...available])];
    }
    return [{ site, position: row.position ?? config?.position ?? 0 }];
  });
  const existing = stored.length ? stored : seedSites.map((site, position) => ({
    site: { ...site, panelIcon: appPanelIcons.get(site.id) ?? site.panelIcon },
    position,
  }));
  const configured = configuredSites.filter(config => !storedIds.has(config.id)).map(({ position, ...site }) => ({
    position,
    site: { ...site, domains: site.domains.filter(domain => !owners.has(domain)), panelIcon: appPanelIcons.get(site.id) },
  }));
  return [...existing, ...configured].sort((a, b) => a.position - b.position || a.site.id.localeCompare(b.site.id)).map(entry => entry.site);
}

// A few seconds of cache keeps proxy.ts from querying on every visit. It is only a speed-up: Next may run the proxy anywhere,
// so a cold instance simply asks again. While the database fails, the last good copy (or the seed) is served and retried every `ttl`.
const ttl = 30_000;
let cache: { at: number; sites: Site[] } | undefined;
let pending: Promise<Site[]> | undefined;
let warnedAt = 0;
const warn = (error: unknown) => {
  if (Date.now() - warnedAt < 60_000) return;
  warnedAt = Date.now();
  console.warn("[sites] no se pudo leer la tabla sites (¿falta correr supabase/schema.sql?), se usa la lista del código:", error);
};

async function fetchSites(): Promise<Site[]> {
  try {
    const response = await supabase("/rest/v1/sites?select=*,site_domains(domain)&order=position.asc,id.asc", {
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000),
    });
    if (response.status === 404) { warn("falta la tabla sites"); return cache?.sites ?? resolveSiteRegistry([]); }
    return resolveSiteRegistry(await response.json() as SiteRow[]);
  } catch (error) {
    warn(error);
    return cache?.sites ?? resolveSiteRegistry([]);
  }
}

/**
 * Every site, inactive ones included, in the order of the panel's switcher. Only for the panel, behind a session: an inactive site is one being
 * prepared, so whoever manages it has to reach it while the public cannot. Everything public goes through listSites and getSite.
 */
export async function listPanelSites(): Promise<Site[]> {
  if (cache && Date.now() - cache.at < ttl) return cache.sites;
  if (!pending) {
    const lookup = fetchSites().then(list => {
      if (pending === lookup) {
        cache = { at: Date.now(), sites: list };
        pending = undefined;
      }
      return list;
    });
    pending = lookup;
  }
  return pending;
}

/** Every active site: the ones the public can reach. */
export const activeSites = (list: Site[]) => list.filter(site => !site.inactive);
export async function listSites(): Promise<Site[]> { return activeSites(await listPanelSites()); }

export async function getPanelSite(id: string) { return findIn(await listPanelSites(), id); }
export async function getSite(id: string) { return findIn(await listSites(), id); }
export async function getSiteForHost(host: string, fallback?: string) { return siteForHostIn(await listSites(), host, fallback); }

/** After a write to the registry, so this instance sees it at once (others catch up within the cache time). */
export function forgetSites() { cache = undefined; pending = undefined; }

/** The two switches of a site in the panel's Aplicaciones: whether the public can reach it, and whether the apps page lists it. */
export type SiteSwitches = { active?: boolean; listed?: boolean };

async function patchSiteSwitches(id: string, switches: SiteSwitches) {
  const response = await supabase(`/rest/v1/sites?id=eq.${id}`, {
    method: "PATCH",
    headers: { Accept: "application/json", "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ ...switches, updated_at: new Date().toISOString() }),
  });
  if (response.status === 404) throw new SupabaseError("Falta la tabla sites del panel.");
  const rows = await response.json() as unknown[];
  return rows.length > 0;
}

export async function setSiteSwitches(id: string, switches: SiteSwitches): Promise<boolean> {
  if (!/^[a-z0-9][a-z0-9-]{1,38}$/.test(id)) return false;
  if (await patchSiteSwitches(id, switches)) {
    forgetSites();
    return true;
  }

  const site = configuredSites.find(entry => entry.id === id);
  if (!site) return false;
  const response = await supabase("/rest/v1/sites?on_conflict=id", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({
      id: site.id, kind: site.kind, name: site.name, url: site.url,
      active: !site.inactive, listed: !site.unlisted, position: site.position,
      ...switches,
    }),
  });
  if (response.status === 404) throw new SupabaseError("Falta la tabla sites del panel.");
  const inserted = await response.json() as unknown[];
  // A simultaneous first write can insert the row while this request is running.
  const changed = inserted.length > 0 || await patchSiteSwitches(id, switches);
  forgetSites();
  return changed;
}
