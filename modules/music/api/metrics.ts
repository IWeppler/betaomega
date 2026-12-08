import { isAdmin } from "@/platform/auth/server";
import { getPanelSite } from "@/platform/sites/server";
import { isReportRange } from "../domain/metrics";
import { metricsReport } from "../data/metrics";

// The panel's metrics of a music site (docs/PATTERNS.md, pattern 8): one read, the report of the last 7, 30 or 90 days.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

/** GET ?days=7|30|90 (30 otherwise): `{ report }`. The screen names songs, albums and categories from the catalogue it already reads. */
export async function getMetrics(request: Request, context: SiteContext) {
  if (!await isAdmin()) return fail(401, "Ingresá como administrador.");
  const site = await getPanelSite((await context.params).site);
  if (site?.kind !== "musica") return fail(404, "Sitio no encontrado.");
  const asked = Number(new URL(request.url).searchParams.get("days"));
  try {
    return Response.json({ report: await metricsReport(site.id, isReportRange(asked) ? asked : 30) }, { headers: noStore });
  } catch (error) {
    console.error("[music] metrics failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    // The usual cause before launch: the metrics section of schema.sql was not run yet.
    return fail(500, "No se pudieron leer las métricas. Si es la primera vez, corré supabase/schema.sql en el SQL Editor de Supabase.");
  }
}
