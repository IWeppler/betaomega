import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { MissingTableError } from "@/platform/db";
import { getPanelSite, publicTags, refreshPublic } from "@/platform/sites/server";
import { cleanEntryInput, DictionaryValidationError, isEntryId } from "../domain/entry";
import { createEntry, deleteEntry, EntryConflictError, readEntries, updateEntry } from "../data/entries";

// The panel's reads and saves of a dictionary site's words (docs/PATTERNS.md, pattern 8). One entry per write, never the whole list.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

async function dictionarySite(context: SiteContext) {
  const site = await getPanelSite((await context.params).site);
  return site?.kind === "diccionario" ? site : null;
}

/** Validation and conflicts go to the person as they are; Supabase failures are logged and summed up. */
function failure(error: unknown, action: string) {
  if (error instanceof EntryConflictError) return fail(409, error.message);
  if (error instanceof DictionaryValidationError) return fail(400, error.message);
  if (error instanceof MissingTableError) return fail(503, error.message);
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  console.error(`[dictionary] ${action} failed:`, error);
  return fail(500, `No se pudo ${action}. Probá de nuevo en un rato.`);
}

/** The body of a write, at most a few kilobytes: one entry. */
async function bodyOf(request: Request) {
  const text = await request.text();
  if (text.length > 10_000) throw new DictionaryValidationError("La entrada es demasiado larga.");
  return JSON.parse(text) as Record<string, unknown>;
}

type Write = (siteId: string, body: Record<string, unknown>) => Promise<Response>;

/** The defence every write shares: the session, the same origin, the site's kind; then the public pages see the change on the next visit. */
function writer(action: string, write: Write) {
  return async (request: Request, context: SiteContext) => {
    if (!sameOrigin(request) || !await isAdmin()) return fail(403, "Ingresá como administrador para guardar.");
    const site = await dictionarySite(context);
    if (!site) return fail(404, "Sitio no encontrado.");
    try {
      const response = await write(site.id, await bodyOf(request));
      refreshPublic(publicTags.dictionary);
      return response;
    } catch (error) { return failure(error, action); }
  };
}

const idOf = (body: Record<string, unknown>) => {
  if (!isEntryId(body.id)) throw new DictionaryValidationError("Falta la palabra que se cambia.");
  return body.id;
};

export async function getEntries(_request: Request, context: SiteContext) {
  if (!await isAdmin()) return fail(401, "Ingresá como administrador.");
  const site = await dictionarySite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    return Response.json({ entries: await readEntries(site.id) }, { headers: noStore });
  } catch (error) { return failure(error, "leer el diccionario"); }
}

/** POST `{ id, word, meaning, kind, note }`: the id comes from the panel, so Deshacer can delete it. Answers `{ entry }`. */
export const postEntry = writer("guardar la palabra", async (siteId, body) =>
  Response.json({ entry: await createEntry(siteId, idOf(body), cleanEntryInput(body)) }, { status: 201, headers: noStore }));

/** PATCH `{ id, revision, word, meaning, kind, note }`: saves only over that revision (409 otherwise). Answers `{ entry }`. */
export const patchEntry = writer("guardar la palabra", async (siteId, body) => {
  const revision = Number(body.revision);
  if (!Number.isInteger(revision) || revision < 1) throw new DictionaryValidationError("Falta la versión de la palabra.");
  return Response.json({ entry: await updateEntry(siteId, idOf(body), revision, cleanEntryInput(body)) }, { headers: noStore });
});

/** DELETE `{ id }`. */
export const removeEntry = writer("eliminar la palabra", async (siteId, body) => {
  await deleteEntry(siteId, idOf(body));
  return Response.json({ ok: true }, { headers: noStore });
});
