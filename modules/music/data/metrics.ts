import "server-only";
import { rpc } from "@/platform/db";
import type { MetricsReport } from "../domain/metrics";

// Server-only access to the music metrics functions (supabase/schema.sql, «Métricas de Hāzsheiel»).
let warned = 0;

/** Counting must never break listening: a failure is swallowed and warned about at most once an hour (usually schema.sql not run again). */
async function quietly<T>(work: () => Promise<T>): Promise<T | null> {
  try { return await work(); } catch (error) {
    if (Date.now() - warned > 3_600_000) {
      warned = Date.now();
      console.warn("[music] no se pudo registrar la métrica de la demo (¿falta correr supabase/schema.sql?):", error instanceof Error ? error.message.slice(0, 200) : "error");
    }
    return null;
  }
}

/** Notes a demo handed out, or its invitation opened, once per listener, song and day. Answers whether it counted. */
export const markDemo = (siteId: string, trackId: string, listener: string, kind: "demo" | "invite") =>
  quietly(() => rpc<boolean>("music_demo_mark", { p_site: siteId, p_track: trackId, p_listener: listener, p_kind: kind })).then(counted => counted === true);

/** Someone came back from the demo's invitation with an account: the base decides whether it is new. Answers what was noted, or null. */
export const markDemoReturn = (siteId: string, trackId: string, accountId: string, listener: string) =>
  quietly(() => rpc<string | null>("music_demo_conversion", { p_site: siteId, p_track: trackId, p_account: accountId, p_listener: listener }));

export const metricsReport = (siteId: string, days: number) => rpc<MetricsReport>("music_metrics_report", { p_site: siteId, p_days: days });
