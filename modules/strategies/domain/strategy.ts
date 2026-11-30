// The strategies of Katawmgil: the algorithms people follow when they do things wrong. Pure code shared by the panel, the API and the public
// site. Each site keeps its whole list as one app_data document, `strategies:<site>`, never queried by parts. The panel sends one strategy
// at a time (`applyStrategyChange`), so several people can edit at once.

export const severities = ["leve", "grave", "extremo"] as const;
export type Severity = (typeof severities)[number];

/** How each severity is named and how many of the three marks it fills, so it is never told by colour alone. */
export const severityInfo: Record<Severity, { label: string; marks: 1 | 2 | 3 }> = {
  leve: { label: "Leve", marks: 1 },
  grave: { label: "Grave", marks: 2 },
  extremo: { label: "Extremo", marks: 3 },
};

/**
 * The scale the list is written in. Scale 1 was leve, media and grave; scale 2 is leve, grave and extremo. "grave" is in both with a
 * different weight, so a value cannot tell its scale by itself: the list says it, and a list without it is read as scale 1.
 */
const severityScale = 2;
/** Scale 1 to 2 by position, so each keeps its marks: media becomes grave, and grave becomes extremo. */
const fromScale1: Record<string, Severity> = { leve: "leve", media: "grave", grave: "extremo" };

export type Strategy = {
  id: string;
  /** Public address: <site>/<slug>. Set on the first save and kept when the name changes, so shared links keep working. */
  slug: string;
  name: string;
  /** The picture of the card. */
  cover?: string;
  /** The picture the card turns into under the pointer. */
  hover?: string;
  severity: Severity;
  /** The whole explanation, on its own page. The card shows its first lines (`excerptOf`). */
  description: string;
  /** One example per item. */
  examples: string[];
  /** The solution for oneself (when the reader has this strategic enemy), told in words. Optional; the public page shows it first. */
  solutionText: string;
  /** The solution for when the reader sees someone else follow this strategy. Optional; the public page shows it after the one for oneself. */
  witnessSolutionText: string;
  /**
   * Ids of the voces sagradas of the solution site (Yakuchil) that answer it, in the book's order. Only ids: the names and addresses are read
   * from that site. Optional, like the text. Documents saved before there could be several have a single `solution`, which
   * cleanStrategyList turns into this list.
   */
  solutions: string[];
  published: boolean;
  /** When it was first published (ISO). Set by the server on save, never taken from the panel. */
  publishedAt?: string;
};
/** `severityScale` is always written by cleanStrategyList; a list built by hand (a test, an empty site) may leave it out. */
export type StrategyList = { revision: number; severityScale?: number; strategies: Strategy[] };

/** A voz sagrada the panel can offer as a solution, and the public page can link to. */
export type Solution = { id: string; name: string; slug: string; published: boolean };

export class StrategyValidationError extends Error {}

const maxStrategies = 500;
const maxName = 120;
const maxDescription = 20000;
const maxExamples = 30;
const maxExample = 1000;
const maxSolutions = 10;
const maxSolutionText = 5000;
const imagePrefix = "/api/images/";
// The same shapes as the upload route gives (lib/images.ts): <uuid>.<ext>, at the root or under the site's folder.
const imagePattern = /^\/api\/images\/(?:[a-z0-9-]+\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;
/** The page with every published strategy. The home page ("/") only opens the site and links here. */
export const strategiesPath = "/enemigos";
/** The page of frequent questions. */
export const faqPath = "/preguntas";
// Routes of the site itself, so a strategy cannot take them.
const reservedSlugs = new Set(["og", "icon", "robots-txt", "sitemap-xml", strategiesPath.slice(1), faqPath.slice(1)]);

function fail(message: string): never {
  throw new StrategyValidationError(message);
}
function text(value: unknown, label: string, max: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") fail(`${label} es inválido.`);
  const clean = value.trim();
  if (clean.length > max) fail(`${label} es demasiado largo (máximo ${max} caracteres).`);
  return clean;
}
function image(value: unknown, label: string) {
  const path = text(value, label, 300);
  if (path && !(path.startsWith(imagePrefix) && imagePattern.test(path))) fail(`${label} es inválida. Subila desde el editor.`);
  return path;
}

/** Lower case, without accents or signs, words joined by dashes. */
export const slugify = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "estrategia";

/** The chosen voices, without empty ids or repeats, in the order they were chosen. */
export function cleanSolutions(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail("La lista de soluciones es inválida.");
  const ids = [...new Set(value.map(item => text(item, "Cada solución", 100)).filter(Boolean))];
  if (ids.length > maxSolutions) fail(`Se admiten hasta ${maxSolutions} soluciones.`);
  return ids;
}

/** Trims each example and drops empty ones and repeats. */
export function cleanExamples(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("La lista de ejemplos es inválida.");
  const seen = new Set<string>();
  const examples: string[] = [];
  for (const item of value) {
    const example = text(item, "Cada ejemplo", maxExample);
    if (!example || seen.has(example.toLowerCase())) continue;
    seen.add(example.toLowerCase());
    examples.push(example);
  }
  if (examples.length > maxExamples) fail(`Se admiten hasta ${maxExamples} ejemplos.`);
  return examples;
}

function cleanStrategy(value: unknown, scale: number): Strategy {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Ficha inválida.");
  const data = value as Record<string, unknown>;
  if (typeof data.id !== "string" || !data.id || data.id.length > 100) fail("Ficha inválida.");
  const name = text(data.name, "El nombre", maxName).replace(/\s+/g, " ");
  if (!name) fail("Escribí el nombre.");
  const severity = scale === severityScale ? data.severity : fromScale1[data.severity as string];
  if (!severities.includes(severity as Severity)) fail(`Elegí la dificultad de ${name}: leve, grave o extremo.`);
  const cover = image(data.cover, "La imagen de portada");
  const hover = image(data.hover, "La imagen al pasar el puntero");
  const solutions = cleanSolutions(data.solutions ?? (data.solution === undefined ? undefined : [data.solution]));
  const strategy: Strategy = {
    id: data.id,
    slug: typeof data.slug === "string" ? data.slug : "",
    name,
    ...(cover ? { cover } : {}),
    ...(hover ? { hover } : {}),
    severity: severity as Severity,
    description: text(data.description, "La descripción", maxDescription),
    examples: cleanExamples(data.examples),
    solutionText: text(data.solutionText, "El texto de la solución para uno mismo", maxSolutionText),
    // Documents saved before this field existed have none: it reads as empty.
    witnessSolutionText: text(data.witnessSolutionText, "El texto de la solución para cuando se presencia", maxSolutionText),
    solutions,
    published: data.published === true,
    ...(typeof data.publishedAt === "string" && !Number.isNaN(Date.parse(data.publishedAt)) ? { publishedAt: new Date(data.publishedAt).toISOString() } : {}),
  };
  // A draft may be incomplete; a published one shows every part on the public site. The solution, text and links alike, is optional.
  if (strategy.published) {
    const missing = [
      !cover && "la imagen de portada",
      !hover && "la imagen al pasar el puntero",
      !strategy.description && "la descripción",
      !strategy.examples.length && "al menos un ejemplo",
    ].filter(Boolean);
    if (missing.length) fail(`Para publicar ${name}, completá ${listOf(missing as string[])}.`);
  }
  return strategy;
}

/** "a, b y c". */
function listOf(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

/** One address per strategy. An existing slug is kept; a new one comes from the name and gets a number if it is taken. */
function assignSlugs(strategies: Strategy[]) {
  const own = strategies.map(s => s.slug).filter(Boolean);
  if (new Set(own).size !== own.length) fail("Hay dos estrategias con la misma dirección.");
  const taken = new Set([...reservedSlugs, ...own]);
  return strategies.map(strategy => {
    if (strategy.slug) return strategy;
    const base = slugify(strategy.name).slice(0, 80).replace(/-+$/, "");
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    return { ...strategy, slug };
  });
}

/** Checks what came from the panel or the base and returns a clean copy with only the known fields. Throws a message for the person. */
export function cleanStrategyList(value: unknown): StrategyList {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Lista inválida.");
  const data = value as Record<string, unknown>;
  if (typeof data.revision !== "number" || !Number.isInteger(data.revision) || data.revision < 0 || !Array.isArray(data.strategies)) fail("Lista inválida.");
  if (data.strategies.length > maxStrategies) fail(`El sitio admite hasta ${maxStrategies} estrategias.`);
  if (data.severityScale !== undefined && data.severityScale !== 1 && data.severityScale !== severityScale) fail("Lista inválida.");
  const scale = data.severityScale === undefined ? 1 : data.severityScale;
  const strategies = data.strategies.map(item => cleanStrategy(item, scale));
  if (new Set(strategies.map(s => s.id)).size !== strategies.length) fail("Hay dos estrategias con el mismo identificador.");
  for (const { slug } of strategies) if (slug && (!/^[a-z0-9-]{1,90}$/.test(slug) || reservedSlugs.has(slug))) fail("Dirección inválida.");
  return { revision: data.revision, severityScale, strategies: assignSlugs(strategies) };
}

/**
 * The first-publication date of each strategy, decided on the server: it keeps the date already stored for that id, whatever the panel sent,
 * and stamps `now` on one published for the first time.
 */
export function stampPublished(stored: Pick<Strategy, "id" | "publishedAt">[], next: Strategy[], now: Date): Strategy[] {
  const dates = new Map(stored.map(item => [item.id, item.publishedAt]));
  return next.map(item => {
    const rest: Strategy = { ...item };
    delete rest.publishedAt;
    const date = dates.get(item.id) ?? (item.published ? now.toISOString() : undefined);
    return date ? { ...rest, publishedAt: date } : rest;
  });
}

/** Published ones, alphabetically (ignoring accents and capitals), then by severity from leve to extremo. */
export function publishedStrategies(list: Strategy[]): Strategy[] {
  return list.filter(s => s.published).sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }) || severityInfo[a.severity].marks - severityInfo[b.severity].marks);
}

/**
 * The strategies before and after the one with `slug` in `list` (the public order, `publishedStrategies`), for the buttons at the end of its
 * page. Null at either end: the first has no previous and the last no next.
 */
export function neighborsOf<T extends Pick<Strategy, "slug">>(list: T[], slug: string): { previous: T | null; next: T | null } {
  const at = list.findIndex(s => s.slug === slug);
  if (at === -1) return { previous: null, next: null };
  return { previous: list[at - 1] ?? null, next: list[at + 1] ?? null };
}

/** Only those of one severity, or all of them without one. */
export const bySeverity = <T extends Pick<Strategy, "severity">>(list: T[], severity: Severity | null) => (severity ? list.filter(s => s.severity === severity) : list);

/** The voz sagrada a strategy points at, or null when it has none or that voice is no longer published. */
/** The voces sagradas a strategy points at, in its order, leaving out those that are not in `solutions` (on the public site: not published). */
export const solutionsOf = (strategy: Pick<Strategy, "solutions">, solutions: Solution[]) => {
  const byId = new Map(solutions.map(s => [s.id, s]));
  return strategy.solutions.map(id => byId.get(id)).filter((s): s is Solution => s !== undefined);
};

/** The start of the description, for the card and the search engines: whole words, at most `max` characters, with "…" when cut. */
export function excerptOf(description: string, max = 180) {
  const flat = description.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).replace(/[\s,.;:]+$/, "")}…`;
}

/** The psalm number of a voice, from the number its name ends with ("Voz sagrada 026" -> 26); null without a voice or a number. */
export const psalmOf = (solution: Pick<Solution, "name"> | null) => {
  const match = solution ? /(\d+)\s*$/.exec(solution.name) : null;
  return match ? Number(match[1]) : null;
};

export const strategySortKeys = ["name", "psalm", "severity", "published"] as const;
export type StrategySortKey = (typeof strategySortKeys)[number];
export type StrategySort = { key: StrategySortKey; ascending: boolean };

/**
 * The panel's table order. Name alphabetically, ignoring accents and capitals; psalm by number; severity from leve to extremo; state with the
 * published first. By psalm means by the first one. Ties go by name, and rows without a psalm always go last, in either direction.
 */
export function sortStrategies<T extends Pick<Strategy, "name" | "severity" | "published">>(rows: T[], sort: StrategySort, psalm: (row: T) => number | null): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "es", { sensitivity: "base" });
  const sign = sort.ascending ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === "psalm") {
      const [x, y] = [psalm(a), psalm(b)];
      if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
      return sign * (x - y) || byName(a, b);
    }
    const order = sort.key === "severity" ? severityInfo[a.severity].marks - severityInfo[b.severity].marks
      : sort.key === "published" ? Number(b.published) - Number(a.published) : byName(a, b);
    return sign * order || byName(a, b);
  });
}

const plainText = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * What the public search looks in: the name and the start of the description, without accents or capitals. Cut to `max` characters so the
 * home page does not carry every description whole.
 */
export const searchKeyOf = (strategy: Pick<Strategy, "name" | "description">, max = 600) => plainText(`${strategy.name} ${strategy.description}`).slice(0, max);

/** Whether a search key holds every word of the query, in any order. An empty query matches everything. */
export const matchesQuery = (key: string, query: string) => plainText(query).split(" ").filter(Boolean).every(word => key.includes(word));

/** A new strategy for the panel's form. */
export const blankStrategy = (id: string): Strategy => ({ id, slug: "", name: "", severity: "leve", description: "", examples: [], solutionText: "", witnessSolutionText: "", solutions: [], published: false });

/** The list with one strategy put in place of the one with its id, or added at the front when it is new. */
export function withStrategy(list: StrategyList, strategy: Strategy): StrategyList {
  const exists = list.strategies.some(s => s.id === strategy.id);
  return { ...list, strategies: exists ? list.strategies.map(s => (s.id === strategy.id ? strategy : s)) : [strategy, ...list.strategies] };
}

export const withoutStrategy = (list: StrategyList, id: string): StrategyList => ({ ...list, strategies: list.strategies.filter(s => s.id !== id) });

/**
 * One edit from the panel: `strategy` is the new version of the strategy with that id, or null to delete it; `base` is the version the person
 * started from, or null when it did not exist. Only that strategy is sent, so people editing different strategies never overwrite each other.
 * `force` saves even when somebody else changed it since `base`.
 */
export type StrategyChange = { id: string; strategy: Strategy | null; base: Strategy | null; force?: boolean };

/** Checks an edit that came from the panel. Throws a message for the person. */
export function cleanStrategyChange(value: unknown): StrategyChange {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Cambio inválido.");
  const data = value as Record<string, unknown>;
  if (typeof data.id !== "string" || !data.id || data.id.length > 100) fail("Cambio inválido.");
  const version = (item: unknown) => {
    if (item === null || item === undefined) return null;
    const strategy = cleanStrategy(item, severityScale);
    if (strategy.id !== data.id) fail("Cambio inválido.");
    return strategy;
  };
  return { id: data.id, strategy: version(data.strategy), base: version(data.base), force: data.force === true };
}

/** Whether two versions of a strategy are the same, leaving out the publication date, which only the server writes. */
export function sameVersion(a: Strategy | null | undefined, b: Strategy | null | undefined) {
  const plain = (s: Strategy | null | undefined) => {
    if (!s) return null;
    const rest: Strategy = { ...s };
    delete rest.publishedAt;
    return JSON.stringify(rest);
  };
  return plain(a) === plain(b);
}

/**
 * Applies an edit to the stored list. When somebody else changed or deleted that strategy after the person opened it (and the edit is not
 * forced), nothing is applied and `conflict` carries what is stored now (null when it was deleted). Otherwise the list comes back checked,
 * with the publication dates decided here and the revision unchanged: the caller saves it.
 */
export function applyStrategyChange(stored: StrategyList, change: StrategyChange, now: Date): { list: StrategyList; conflict?: undefined } | { conflict: Strategy | null; list?: undefined } {
  const current = stored.strategies.find(s => s.id === change.id) ?? null;
  if (!change.force && !sameVersion(current, change.base)) return { conflict: current };
  // A stored strategy keeps its address whatever the panel sent, so shared links keep working.
  const edited = change.strategy ? withStrategy(stored, { ...change.strategy, slug: current?.slug ?? change.strategy.slug }) : withoutStrategy(stored, change.id);
  const list = cleanStrategyList({ ...edited, severityScale });
  return { list: { ...list, strategies: stampPublished(stored.strategies, list.strategies, now) } };
}
