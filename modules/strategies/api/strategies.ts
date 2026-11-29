import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { getPanelSite, publicTags, refreshPublic } from "@/platform/sites/server";
import { StrategyValidationError } from "../domain/strategy";
import { readSolutions, readStrategies, saveStrategies, StrategyConflictError } from "../data/strategies";
import { voteTotals } from "../data/votes";

// The panel's reads and saves of a strategy site's list (docs/PATTERNS.md, pattern 8).

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

async function strategySite(context: SiteContext) {
  const site = await getPanelSite((await context.params).site);
  return site?.kind === "estrategias" && site.strategies ? { site, options: site.strategies } : null;
}

/** Validation and conflicts go to the person as they are; Supabase failures are logged and summed up. */
function failure(error: unknown, action: string) {
  if (error instanceof StrategyConflictError) return fail(409, error.message);
  if (error instanceof StrategyValidationError) return fail(400, error.message);
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  console.error(`[strategies] ${action} failed:`, error);
  return fail(500, `No se pudo ${action}. Probá de nuevo en un rato.`);
}

/**
 * The list, the voces sagradas that can be chosen as solutions (drafts included) and the readers' votes of each strategy. A failed read of the
 * voices leaves the list editable, without choices; a failed read of the votes (schema.sql not run yet) leaves them out.
 */
export async function getStrategies(_request: Request, context: SiteContext) {
  if (!await isAdmin()) return fail(401, "Ingresá como administrador.");
  const found = await strategySite(context);
  if (!found) return fail(404, "Sitio no encontrado.");
  try {
    const [list, solutions, votes] = await Promise.all([
      readStrategies(found.site.id),
      readSolutions(found.options.solutionSite, true).catch(error => { console.error("[strategies] solutions read failed:", error); return null; }),
      voteTotals(found.site.id).catch(error => { console.warn("[strategies] votes read failed (¿falta correr supabase/schema.sql?):", error instanceof Error ? error.message : error); return null; }),
    ]);
    return Response.json({ list, solutions, votes }, { headers: noStore });
  } catch (error) { return failure(error, "leer las estrategias"); }
}

/** PUT the whole list, with the revision that was read. The public site sees the change on the next visit. */
export async function putStrategies(request: Request, context: SiteContext) {
  if (!sameOrigin(request) || !await isAdmin()) return fail(403, "Ingresá como administrador para guardar.");
  const found = await strategySite(context);
  if (!found) return fail(404, "Sitio no encontrado.");
  try {
    const body = await request.text();
    if (body.length > 3_000_000) return fail(413, "Las estrategias son demasiado largas.");
    const stored = await saveStrategies(found.site.id, JSON.parse(body));
    refreshPublic(publicTags.strategies);
    return Response.json(stored, { headers: noStore });
  } catch (error) { return failure(error, "guardar las estrategias"); }
}
