import { randomUUID } from "node:crypto";
import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { MissingTableError } from "@/platform/db";
import { getPanelSite, publicTags, refreshPublic } from "@/platform/sites/server";
import { removeFiles, signedDownloadUrl, signedUploadUrl, storedFile } from "@/platform/storage/server";
import {
  audioFormatFor, audioPathFor, cleanAlbumInput, isAudioPathOf, cleanCategoryInput, cleanTrackInput, isMusicId, maxAudioBytes, MusicValidationError,
} from "../domain/catalog";
import {
  createAlbum, createCategory, createTrack, deleteAlbum, deleteCategory, deleteTrack, MusicConflictError, orderCategories, readCatalog,
  updateAlbum, updateCategory, updateTrack,
} from "../data/catalog";

// The panel's reads and saves of a music site's catalogue (docs/PATTERNS.md, pattern 8). One item per write, never the whole catalogue.

type SiteContext = { params: Promise<{ site: string }> };
type Body = Record<string, unknown>;
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });
const ok = (data: unknown, status = 200) => Response.json(data, { status, headers: noStore });

async function musicSite(context: SiteContext) {
  const site = await getPanelSite((await context.params).site);
  return site?.kind === "musica" ? site : null;
}

/** Validation and conflicts go to the person as they are; Supabase failures are logged and summed up. */
function failure(error: unknown, action: string) {
  if (error instanceof MusicConflictError) return fail(409, error.message);
  if (error instanceof MusicValidationError) return fail(400, error.message);
  if (error instanceof MissingTableError) return fail(503, error.message);
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  console.error(`[music] ${action} failed:`, error);
  return fail(500, `No se pudo ${action}. Probá de nuevo en un rato.`);
}

/** The body of a write: one item, the song's synced lyrics being the largest part. */
async function bodyOf(request: Request) {
  const text = await request.text();
  if (text.length > 40_000) throw new MusicValidationError("Los datos son demasiado largos.");
  return JSON.parse(text) as Body;
}

/** The defence every write shares: the session, the same origin, the site's kind; then the public pages see the change on the next visit. */
function writer(action: string, write: (siteId: string, body: Body) => Promise<Response>) {
  return async (request: Request, context: SiteContext) => {
    if (!sameOrigin(request) || !await isAdmin()) return fail(403, "Ingresá como administrador para guardar.");
    const site = await musicSite(context);
    if (!site) return fail(404, "Sitio no encontrado.");
    try {
      const response = await write(site.id, await bodyOf(request));
      refreshPublic(publicTags.music);
      return response;
    } catch (error) { return failure(error, action); }
  };
}

const idOf = (body: Body) => {
  if (!isMusicId(body.id)) throw new MusicValidationError("Falta lo que se cambia.");
  return body.id;
};
const revisionOf = (body: Body) => {
  const revision = Number(body.revision);
  if (!Number.isInteger(revision) || revision < 1) throw new MusicValidationError("Falta la versión de lo que se cambia.");
  return revision;
};

/** Deleting a file that nothing uses any more: a failure leaves a file behind, never a song without its audio, so it is only logged. */
async function forget(siteId: string, path: string | null) {
  if (!path) return;
  try { await removeFiles("audio", siteId, [path]); } catch (error) { console.error("[music] audio delete failed:", error); }
}

/** A song's audio must be in the bucket before the song keeps its path: the browser may say it uploaded a file that never arrived. */
async function checkAudio(siteId: string, path: string | null) {
  if (path && !await storedFile("audio", siteId, path)) throw new MusicValidationError("El audio no terminó de subirse. Volvé a elegir el archivo.");
}

export async function getCatalog(_request: Request, context: SiteContext) {
  if (!await isAdmin()) return fail(401, "Ingresá como administrador.");
  const site = await musicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try { return ok({ catalog: await readCatalog(site.id) }); } catch (error) { return failure(error, "leer la música"); }
}

/** POST `{ id, title, artistName, albumTitle, trackNumber, categoryNames, audioPath, durationSeconds, published }`. Answers `{ track }`. */
export const postTrack = writer("guardar la canción", async (siteId, body) => {
  const input = cleanTrackInput(body, siteId);
  await checkAudio(siteId, input.audioPath);
  return ok({ track: await createTrack(siteId, idOf(body), input) }, 201);
});

/** PATCH the same with `revision`: saves only over that version (409 otherwise). An audio the song no longer uses is deleted. */
export const patchTrack = writer("guardar la canción", async (siteId, body) => {
  const input = cleanTrackInput(body, siteId);
  await checkAudio(siteId, input.audioPath);
  const { track, replacedAudio } = await updateTrack(siteId, idOf(body), revisionOf(body), input);
  await forget(siteId, replacedAudio);
  return ok({ track });
});

/** DELETE `{ id }`: the song and its audio. */
export const removeTrack = writer("eliminar la canción", async (siteId, body) => {
  await forget(siteId, await deleteTrack(siteId, idOf(body)));
  return ok({ ok: true });
});

export const postAlbum = writer("guardar el álbum", async (siteId, body) => ok({ album: await createAlbum(siteId, idOf(body), cleanAlbumInput(body)) }, 201));
export const patchAlbum = writer("guardar el álbum", async (siteId, body) => ok({ album: await updateAlbum(siteId, idOf(body), revisionOf(body), cleanAlbumInput(body)) }));
export const removeAlbum = writer("eliminar el álbum", async (siteId, body) => { await deleteAlbum(siteId, idOf(body)); return ok({ ok: true }); });

export const postCategory = writer("guardar la categoría", async (siteId, body) => ok({ category: await createCategory(siteId, idOf(body), cleanCategoryInput(body)) }, 201));
export const patchCategory = writer("guardar la categoría", async (siteId, body) => ok({ category: await updateCategory(siteId, idOf(body), revisionOf(body), cleanCategoryInput(body)) }));
export const removeCategory = writer("eliminar la categoría", async (siteId, body) => { await deleteCategory(siteId, idOf(body)); return ok({ ok: true }); });
/** PUT `{ ids }`: the categories in their new order. Answers every category with its place. */
export const putCategoryOrder = writer("ordenar las categorías", async (siteId, body) => {
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (!ids.length || ids.length > 200 || !ids.every(isMusicId)) throw new MusicValidationError("Falta el orden de las categorías.");
  return ok({ categories: await orderCategories(siteId, ids) });
});

/**
 * POST `{ extension, size }`: where the browser uploads a song's audio, straight to the private bucket (a function takes no body over 4.5 MB).
 * Answers `{ path, uploadUrl, type }`; the browser sends the file with PUT and that type, then saves the song with `path`.
 */
export async function postUpload(request: Request, context: SiteContext) {
  if (!sameOrigin(request) || !await isAdmin()) return fail(403, "Ingresá como administrador para subir audio.");
  const site = await musicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const body = await bodyOf(request);
    const format = audioFormatFor(String(body.extension));
    if (!format) return fail(400, "Elegí un audio MP3 o M4A.");
    const size = Number(body.size);
    if (!Number.isFinite(size) || size <= 0) return fail(400, "El archivo está vacío.");
    if (size > maxAudioBytes) return fail(413, "El audio puede pesar hasta 30 MB. Exportalo a 128 o 160 kbps.");
    const path = audioPathFor(site.id, randomUUID(), format.extension);
    return ok({ path, uploadUrl: await signedUploadUrl("audio", site.id, path), type: format.type }, 201);
  } catch (error) { return failure(error, "preparar la subida del audio"); }
}

/** A song's audio for the panel (the lyrics sync tool): an address that lasts an hour. Only an administrator, only a file of this site. */
export async function getAudio(request: Request, context: SiteContext) {
  if (!await isAdmin()) return fail(403, "Ingresá como administrador.");
  const site = await musicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  const path = new URL(request.url).searchParams.get("path");
  if (!isAudioPathOf(site.id, path)) return fail(400, "El audio no es de este sitio.");
  try {
    return ok({ url: await signedDownloadUrl("audio", site.id, path, 3600) });
  } catch (error) { return failure(error, "abrir el audio"); }
}
