import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { MissingTableError } from "@/platform/db";
import { getPanelSite, publicTags, refreshPublic } from "@/platform/sites/server";
import { planSent } from "../domain/bulk";
import { DictionaryValidationError, isEntryId } from "../domain/entry";
import { deleteEntries, importEntries, PartialImportError, readEntries } from "../data/entries";

// The bulk upload of a dictionary site (docs/PATTERNS.md, pattern 8). The panel sends only the rows it will write; the server plans them again
// over what is stored now, so a browser never decides what gets written, and an entry stored meanwhile is not duplicated.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });
/** About a thousand bytes per row is far more than a row can hold (word, meaning, kind and a note of a thousand letters). */
const maxBody = 6_000_000;

async function guard(request: Request, context: SiteContext) {
  if (!sameOrigin(request) || !await isAdmin()) return { error: fail(403, "Ingresá como administrador para guardar.") };
  const site = await getPanelSite((await context.params).site);
  if (site?.kind !== "diccionario") return { error: fail(404, "Sitio no encontrado.") };
  const body = await request.text();
  if (body.length > maxBody) return { error: fail(413, "El archivo es demasiado grande: cargalo en partes.") };
  return { siteId: site.id, body: JSON.parse(body) as Record<string, unknown> };
}

function failure(error: unknown, action: string) {
  if (error instanceof DictionaryValidationError) return fail(400, error.message);
  if (error instanceof MissingTableError) return fail(503, error.message);
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  console.error(`[dictionary] ${action} failed:`, error);
  return fail(500, `No se pudo ${action}. Probá de nuevo en un rato.`);
}

/**
 * POST `{ rows: [{ word, meaning, kind, note }] }`. Answers `{ created, updated, unchanged, conflicts, errors }`: the new entries, each changed
 * entry with the revision it had (for Deshacer), how many were already there, how many somebody else changed meanwhile and how many rows were
 * refused. A failure halfway answers 500 with what was already written, so the screen can say it and undo it.
 */
export async function postImport(request: Request, context: SiteContext) {
  try {
    const checked = await guard(request, context);
    if ("error" in checked) return checked.error;
    const plan = planSent(checked.body.rows, await readEntries(checked.siteId));
    const created = plan.flatMap(row => row.status === "new" ? [row.input] : []);
    const changed = plan.flatMap(row => row.status === "change" ? [{ id: row.existing.id, revision: row.existing.revision, input: row.input, before: row.existing }] : []);
    try {
      const result = await importEntries(checked.siteId, created, changed);
      const before = new Map(changed.map(change => [change.id, change.before]));
      return Response.json({
        created: result.created,
        updated: result.updated.map(({ after }) => ({ before: before.get(after.id), after })),
        unchanged: plan.filter(row => row.status === "same").length,
        conflicts: result.conflicts,
        errors: plan.filter(row => row.status === "error").length,
      }, { headers: noStore });
    } catch (error) {
      if (!(error instanceof PartialImportError)) throw error;
      console.error("[dictionary] import stopped halfway:", error.cause);
      const message = error.cause instanceof DictionaryValidationError ? error.cause.message : "La carga se cortó por un error de la base.";
      return Response.json({ error: `${message} Se guardaron ${error.created.length} palabras nuevas y ${error.updated} cambios antes de cortarse.`, created: error.created },
        { status: error.cause instanceof DictionaryValidationError ? 409 : 500, headers: noStore });
    } finally {
      refreshPublic(publicTags.dictionary);
    }
  } catch (error) { return failure(error, "cargar las palabras"); }
}

/** POST `{ ids }` to …/import/undo: deletes the entries a bulk upload created. */
export async function undoImport(request: Request, context: SiteContext) {
  try {
    const checked = await guard(request, context);
    if ("error" in checked) return checked.error;
    const ids = checked.body.ids;
    if (!Array.isArray(ids) || !ids.every(isEntryId)) throw new DictionaryValidationError("Faltan las palabras que se deshacen.");
    await deleteEntries(checked.siteId, ids);
    refreshPublic(publicTags.dictionary);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) { return failure(error, "deshacer la carga"); }
}
