import { sameOrigin } from "@/platform/auth/server";
import { notify } from "@/platform/notifications/server";
import { MissingTableError } from "@/platform/db";
import { getSite } from "@/platform/sites/server";
import { cleanReport } from "../domain/report";
import { addReportedWords, ReportLimitError } from "../data/entries";

// The translator's «Avisanos» (public, no session): the Spanish words a visitor did not find become drafts «Por traducir» in the panel. The same
// origin, single words only, ten per request, and a limit per site and hour (domain/report.ts). Nothing reaches the public site until someone
// writes the word in yhwhnez, so a bogus word only costs a deletion in the panel.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

/** POST `{ words: ["perro", "correr"] }`. Answers `{ added }`: how many were new (the others were already loaded or asked for). */
export async function postReport(request: Request, context: SiteContext) {
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");
  const site = await getSite((await context.params).site);
  if (!site || site.kind !== "diccionario" || site.inactive) return fail(404, "Sitio no encontrado.");
  try {
    const text = await request.text();
    if (text.length > 2000) return fail(413, "Son demasiadas palabras.");
    let words: string[];
    try { words = cleanReport(JSON.parse(text)); } catch (error) {
      return fail(400, error instanceof SyntaxError ? "Datos inválidos." : (error as Error).message);
    }
    const added = await addReportedWords(site.id, words);
    // After the answer, never failing it: the panel's phones learn which words were asked for.
    if (added.length) notify({ siteId: site.id, event: "diccionario.word_requested", words: added });
    return Response.json({ added: added.length }, { headers: noStore });
  } catch (error) {
    if (error instanceof ReportLimitError) return fail(429, error.message);
    if (error instanceof MissingTableError) return fail(503, "El diccionario no está disponible.");
    console.error("[dictionary] report failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return fail(500, "No se pudo enviar el aviso. Probá de nuevo en un rato.");
  }
}
