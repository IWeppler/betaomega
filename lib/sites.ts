// Types and pure helpers for the public sites. The live registry is the `sites` table (lib/site-registry.ts); this file only holds
// the seed used when the table is missing or unreachable, so the sites never go down with the database. Keep it free of server-only code.
export const siteKinds = ["herboristeria", "recetas", "productos", "sauna", "estrategias", "diccionario", "musica", "conversor"] as const;
export type SiteKind = (typeof siteKinds)[number];
/** What the panel calls each kind of site: under the site's name in the switcher and in the Aplicaciones table. */
export const siteKindLabels: Record<SiteKind, string> = {
  herboristeria: "Hierbas",
  recetas: "Recetas",
  productos: "Productos",
  sauna: "Sauna",
  estrategias: "Estrategias",
  diccionario: "Diccionario",
  musica: "Música",
  conversor: "Conversor",
};
/**
 * The kinds whose inactive sites can be seen before switching them on, behind the panel's session (app/panel/vista-previa). The panel offers
 * «Vista previa» only for these: an inactive site of another kind answers nowhere.
 */
export const previewKinds: readonly SiteKind[] = ["sauna", "musica", "conversor"];
export const hasPreview = (kind: string) => (previewKinds as readonly string[]).includes(kind);
/** What changes between product sites (kind "productos"). */
export type ProductSiteOptions = {
  /** What the site calls what it publishes, in lower case. `productWords` (lib/products.ts) builds the phrases. */
  items: { one: string; many: string; feminine: boolean };
  /** Heading of the description, in the panel and on the public page. */
  descriptionLabel: string;
  /** Heading of the searchable phrases when the site uses a different label. */
  keywordsLabel?: string;
  /** The editor and public detail include an optional water quantity and frequency. */
  waterDetails?: boolean;
  /** Each product must say whether it is for drinking or for the skin, and the public pages show it as a warning sign. */
  application: boolean;
  /** Accent colour of the public site. It must keep 4.5:1 contrast with white text. */
  accent: string;
  /** Icon files in public/: with transparent corners, and full bleed for Android and Apple. Without them, /icon draws the site's initial. */
  icon?: { any: string; maskable: string };
  /** Colour of the installed app (status bar, splash screen) and of the browser's bar. Without it, the bar is pale and the app takes the accent. */
  appColor?: string;
  /** Social card in public/, 1200 × 630. Without it, /og draws the name on the accent colour. */
  og?: string;
  /**
   * The advice of the day (modules/advice): the panel gets a section to edit it, named after its chapters ("Zanshei"), and the public site
   * shows one advice a day once the book has some. Its chapters have no "para qué sirve": they are not products.
   */
  advice?: { chapterName: string };
  /**
   * "news": the home page of modules/voices (the last one published in front, the latest beside, the advice of the day aside) instead of the
   * plain grid, and the panel's Sitio asks for the YouTube channel.
   */
  landing?: "news";
};
/** What changes between strategy sites (kind "estrategias", modules/strategies). */
export type StrategySiteOptions = {
  /** Accent colour of the public site. It must keep 4.5:1 contrast with white text. */
  accent: string;
  /** Id of the product site whose voces sagradas are the solutions (Yakuchil). */
  solutionSite: string;
  /** Icon files in public/, pre-rendered by scripts/generate-icons.mjs. Without them, /icon draws the site's initial. */
  icon?: { any: string; maskable: string };
  /** Social card in public/, 1200 × 630. Without it, the pages share no image. */
  og?: string;
  /** Picture in public/ behind every page, with parallax (shared/ui/parallax-backdrop.tsx). Without it, the ground is plain. */
  backdrop?: string;
};
/** What changes between music sites (kind "musica", modules/music): today Hāzsheiel, the owner's own songs to listen to. */
export type MusicSiteOptions = {
  /**
   * Accent colour of the public site, which is dark: it must keep 4.5:1 contrast with the dark ground (#0b0b0f), because it is also used as
   * text there, and buttons filled with it carry dark text.
   */
  accent: string;
  /** Icon files in public/, pre-rendered by scripts/generate-icons.mjs. Without them, /icon draws the site's initial. */
  icon?: { any: string; maskable: string };
  /** Social card, 1200 × 630. Without it, the pages share no image. */
  og?: string;
  /** The logo as it is, shown at the top of the home page. */
  logo?: string;
};
/** What changes between dictionary sites (kind "diccionario", modules/dictionary): today Iqusion, Spanish and other languages to yhwhnez. */
export type DictionarySiteOptions = {
  /** Accent colour of the public site. It must keep 4.5:1 contrast with white text. */
  accent: string;
  /** Icon files in public/, pre-rendered by scripts/generate-icons.mjs. Without them, /icon draws the site's initial. */
  icon?: { any: string; maskable: string };
  /** Social card, 1200 × 630. Without it, the pages share no image. */
  og?: string;
  /** The logo as it is, shown at the top of the home page. */
  logo?: string;
  /** Picture in public/ behind every page, with parallax (shared/ui/parallax-backdrop.tsx). Without it, the ground is plain. */
  backdrop?: string;
  /**
   * Depth map of the backdrop in public/ (grey, near = white), made once with scripts/make-depth-map.mjs. With it, the picture sways in
   * depth (shared/ui/depth-picture.tsx); without it, it only has the scroll parallax.
   */
  backdropDepth?: string;
};
export type Site = {
  id: string;
  kind: SiteKind;
  name: string;
  /** Hosts without "www." or port. The first one is not special: `url` is the canonical address. */
  domains: string[];
  /** Canonical origin for metadata and shared links. */
  url: string;
  /** Key of the catalogue document in app_data. Herboristerías only: recipe sites use the recipes table. */
  catalogKey?: string;
  /** App icon in public/, shown in the panel's site switcher. Without it, the switcher shows the site's initial. */
  panelIcon?: string;
  /** Product sites only. */
  products?: ProductSiteOptions;
  /** Strategy sites only. */
  strategies?: StrategySiteOptions;
  /** Dictionary sites only. */
  dictionary?: DictionarySiteOptions;
  /** Music sites only. */
  music?: MusicSiteOptions;
  /** Left out of the apps page of the panel's host (app/central), though it may be active on its own host. Switched in the panel's Aplicaciones. */
  unlisted?: true;
  /** Being prepared: the panel manages it, the public cannot reach it. Only lib/site-registry.ts's panel functions return such a site. */
  inactive?: true;
};

export const purificationProductOptions = {
  descriptionLabel: "Ingredientes",
  keywordsLabel: "Preparación",
  waterDetails: true,
} satisfies Partial<ProductSiteOptions>;

/** The sites that existed before the registry table. Fallback only: read sites through lib/site-registry.ts. */
export const seedSites: Site[] = [
  { id: "nekurel", kind: "herboristeria", name: "Ñekurel", domains: ["nekurel.com", "nekurel.vercel.app", "nekurel.localhost"], url: "https://nekurel.vercel.app", catalogKey: "catalog", unlisted: true },
  // No own domain yet: add it to `domains` and `url` once it is bought.
  { id: "comidasdelcielo", kind: "recetas", name: "Comidas del cielo", domains: ["comidasdelcielo.vercel.app", "comidasdelcielo.localhost"], url: "https://comidasdelcielo.vercel.app", panelIcon: "/comidasdelcielo-icon.png" },
  { id: "purificacion", kind: "productos", name: "Purificación", domains: ["purificacion.vercel.app", "purificacion.localhost"], url: "https://purificacion.vercel.app", panelIcon: "/purificacion-icon.png", products: { items: { one: "agua", many: "aguas", feminine: true }, ...purificationProductOptions, application: true, accent: "#0b6e99", icon: { any: "/purificacion-icon.png", maskable: "/purificacion-icon-maskable.png" } }, unlisted: true },
  { id: "yakuchil", kind: "productos", name: "Yakuchil", domains: ["yakuchil.vercel.app", "yakuchil.localhost"], url: "https://yakuchil.vercel.app", panelIcon: "/icons/yakuchil-icon-64.png", products: { items: { one: "voz sagrada", many: "voces sagradas", feminine: true }, descriptionLabel: "Descripción", application: false, accent: "#8a5a12", icon: { any: "/yakuchil-icon.png", maskable: "/yakuchil-icon-maskable.png" }, appColor: "#000000", og: "/icons/yakuchil-og.jpg", advice: { chapterName: "Zanshei" }, landing: "news" } },
];

/** Apps shipped by this deployment. The panel creates their registry row when it first saves a switch. */
export const configuredSites: (Site & { position: number })[] = [
  {
    id: "matematrionica", kind: "conversor", name: "Matematrionica",
    domains: ["matematrionica.vercel.app", "matematrionica.localhost"],
    url: "https://matematrionica.vercel.app", inactive: true, position: 8,
  },
];

/** Assets shipped with the app, used by the switcher and the apps directory. */
export const appPanelIcons = new Map<string, string>([
  ["matematrionica", "/matematrionica-icon.svg"],
]);

export const normalizeHost = (host: string) => host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
export const findIn = (list: Site[], id: string) => list.find(site => site.id === id);
/** Unknown hosts (localhost, the shop tablet's LAN IP, preview deploys) get the default site. */
export function siteForHostIn(list: Site[], host: string, fallback = "nekurel"): Site | undefined {
  const name = normalizeHost(host);
  return list.find(site => site.domains.includes(name)) ?? findIn(list, fallback);
}

/** The central admin panel lives on its own neutral host. PANEL_HOSTS is a comma-separated list. */
export const defaultPanelHosts = "betayomega.vercel.app,panel.localhost";
export function isPanelHost(host: string, configured = defaultPanelHosts) {
  const name = normalizeHost(host);
  return configured.split(",").map(h => h.trim().toLowerCase()).filter(Boolean).includes(name);
}
