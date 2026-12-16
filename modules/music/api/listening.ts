import { siteAccountOf } from "@/platform/accounts/server";
import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { getPanelSite, getSite } from "@/platform/sites/server";
import { isMusicId } from "../domain/catalog";
import { cleanDemoEvent } from "../domain/metrics";
import { favoritesOf, grantStream, listenerOf, publicCatalog, recordPlay, setFavorite } from "../data/listening";
import { markDemo, markDemoReturn } from "../data/metrics";

// What the public site of a music site asks while someone listens (docs/PATTERNS.md, pattern 8): each song's signed address, the plays and the
// favourites. Listening needs no account; favourites do. Writes need the same origin. Nothing here is cached.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });
/** Songs one listener may start in an hour: far above anyone listening, skipping included, and low enough to stop a script copying the catalogue. */
const streamsPerHour = 240;

/** The music site, when it is on; an inactive one only for an administrator (the panel's preview, /vista-previa). */
async function listeningSite(context: SiteContext) {
  const id = (await context.params).site;
  const site = await getSite(id) ?? (await isAdmin() ? await getPanelSite(id) : undefined);
  return site?.kind === "musica" ? site : undefined;
}

const addressOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";

function failure(error: unknown, action: string) {
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  console.error(`[music] ${action} failed:`, error instanceof Error ? error.message.slice(0, 200) : "error");
  return fail(500, `No se pudo ${action}. Probá de nuevo en unos minutos.`);
}

/** A small JSON body with a song's id (the only thing these writes take). */
async function trackOf(request: Request) {
  const text = await request.text();
  if (text.length > 300) return null;
  const body = JSON.parse(text) as { trackId?: unknown; favorite?: unknown };
  return isMusicId(body.trackId) ? { trackId: body.trackId, favorite: body.favorite === true } : null;
}

/**
 * GET ?track=<id>: a signed address for the song, its lyrics and `demo` (the seconds a person without an account may hear, else null). 404 if it is
 * not published, 429 past the limit.
 */
export async function getStream(request: Request, context: SiteContext) {
  const site = await listeningSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  const params = new URL(request.url).searchParams;
  if (params.get("offline") === "library") {
    try {
      const catalog = await publicCatalog(site.id);
      return Response.json({ trackIds: catalog.tracks.map(track => track.id) }, { headers: noStore });
    } catch (error) { return failure(error, "verificar las descargas"); }
  }
  const trackId = params.get("track");
  if (!isMusicId(trackId)) return fail(400, "Canción inválida.");
  try {
    const account = await siteAccountOf(request, site.id);
    if (params.get("offline") === "1" && !account) return fail(401, "Ingresá para descargar canciones.");
    const grant = await grantStream(site.id, trackId, listenerOf(account?.id ?? null, addressOf(request)), streamsPerHour, Boolean(account));
    if (grant.status === "missing") return fail(404, "Esta canción ya no está disponible.");
    if (grant.status !== "ok") return fail(429, "Escuchaste muchas canciones seguidas. Probá de nuevo en un rato.");
    return Response.json({ url: grant.url, lyrics: grant.lyrics, demo: grant.demo }, { headers: noStore });
  } catch (error) { return failure(error, "cargar la canción"); }
}

/** POST { trackId }: the browser says the song sounded long enough. The server counts it only if its own rule agrees: `{ counted }`. */
export async function postPlay(request: Request, context: SiteContext) {
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");
  const site = await listeningSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const body = await trackOf(request);
    if (!body) return fail(400, "Canción inválida.");
    const account = await siteAccountOf(request, site.id);
    const counted = await recordPlay(site.id, body.trackId, listenerOf(account?.id ?? null, addressOf(request)), account?.id ?? null);
    return Response.json({ counted }, { headers: noStore });
  } catch (error) { return failure(error, "contar la escucha"); }
}

/** GET: the signed-in person's favourite songs, `{ trackIds }`, the latest first. 401 without an account. */
export async function getFavorites(request: Request, context: SiteContext) {
  const site = await listeningSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const account = await siteAccountOf(request, site.id);
    if (!account) return fail(401, "Ingresá para ver tus favoritas.");
    return Response.json({ trackIds: await favoritesOf(site.id, account.id) }, { headers: noStore });
  } catch (error) { return failure(error, "leer tus favoritas"); }
}

/** PUT { trackId, favorite }: keeps or drops one favourite of the signed-in person. The pages list only published songs, so a draft never shows. */
export async function putFavorite(request: Request, context: SiteContext) {
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");
  const site = await listeningSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const body = await trackOf(request);
    if (!body) return fail(400, "Canción inválida.");
    const account = await siteAccountOf(request, site.id);
    if (!account) return fail(401, "Ingresá para guardar tus favoritas.");
    await setFavorite(site.id, account.id, body.trackId, body.favorite);
    return Response.json({ trackId: body.trackId, favorite: body.favorite }, { headers: noStore });
  } catch (error) {
    // A song that is not there (deleted, or an id made up) breaks the foreign key.
    if (error instanceof Error && error.message.includes("23503")) return fail(404, "Esta canción ya no está disponible.");
    return failure(error, "guardar tu favorita");
  }
}

/**
 * POST { kind, trackId }: the demo's invitation opened ("invite", counted only on top of a demo the server handed this listener minutes ago), or
 * the person came back from it signed in ("return", needs the account; the base decides whether it is new). `{ counted }`; counting never fails
 * the page.
 */
export async function postDemo(request: Request, context: SiteContext) {
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");
  const site = await listeningSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const text = await request.text();
    if (text.length > 300) return fail(413, "Datos demasiado largos.");
    let event;
    try { event = cleanDemoEvent(JSON.parse(text)); } catch { return fail(400, "Datos inválidos."); }
    const account = await siteAccountOf(request, site.id);
    const listener = listenerOf(account?.id ?? null, addressOf(request));
    if (event.kind === "invite") return Response.json({ counted: await markDemo(site.id, event.trackId, listener, "invite") }, { headers: noStore });
    if (!account) return fail(401, "Ingresá primero.");
    return Response.json({ counted: await markDemoReturn(site.id, event.trackId, account.id, listener) !== null }, { headers: noStore });
  } catch (error) { return failure(error, "contar la demo"); }
}
