import { isAdmin, sameOrigin } from "@/platform/auth/server";
import { siteKindLabels } from "@/platform/sites";
import { SupabaseError } from "@/platform/db";
import { listPanelSites, publicTags, refreshPublic, setSiteSwitches } from "@/platform/sites/server";
import { AppValidationError, parseAppSwitch, type AppRow } from "../domain/apps";

// Every app of the platform with its on/off switch (docs/PATTERNS.md, pattern 8). Not scoped to a site: it is the registry itself.

const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });

async function rows(): Promise<AppRow[]> {
  return (await listPanelSites()).map(site => ({
    id: site.id, name: site.name, kind: site.kind, kindLabel: siteKindLabels[site.kind], url: site.url,
    ...(site.panelIcon ? { panelIcon: site.panelIcon } : {}), active: !site.inactive, listed: !site.unlisted,
  }));
}

export async function getApps() {
  if (!await isAdmin()) return fail(401, "Ingresá como administrador.");
  return Response.json({ apps: await rows() }, { headers: noStore });
}

/** PATCH `{ id, active }` or `{ id, listed }`: answers `{ apps }` with the table as it is now. The public pages see the change on the next visit. */
export async function patchApp(request: Request) {
  if (!sameOrigin(request) || !await isAdmin()) return fail(403, "Ingresá como administrador para guardar.");
  try {
    const body = await request.text();
    if (body.length > 1_000) return fail(413, "Datos inválidos.");
    const change = parseAppSwitch(JSON.parse(body));
    if (!await setSiteSwitches(change.id, { [change.switch]: change.on })) return fail(404, "Esa aplicación no está en la base: falta correr supabase/schema.sql.");
    refreshPublic(publicTags.sites);
    return Response.json({ apps: await rows() }, { headers: noStore });
  } catch (error) {
    if (error instanceof AppValidationError) return fail(400, error.message);
    if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
    // The column `listed` comes with schema.sql: until it runs, that switch cannot be saved.
    if (error instanceof SupabaseError && error.message.includes("listed")) return fail(503, "Falta correr supabase/schema.sql para elegir qué aparece en la página de apps.");
    console.error("[apps] switch failed:", error);
    return fail(500, "No se pudo cambiar la aplicación. Probá de nuevo en un rato.");
  }
}
