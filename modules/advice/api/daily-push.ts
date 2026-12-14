import { ECDH } from "node:crypto";
import { equal, sameOrigin } from "@/platform/auth/server";
import { applicationServerKey, cleanSubscription } from "@/platform/notifications";
import { vapidKeys } from "@/platform/notifications/server";
import { getSite, getSiteForHost } from "@/platform/sites/server";
import { deleteDailySubscription, deliverDailyPush, saveDailySubscription } from "../data/daily-push";
import { allowedPushEndpoint, dailyPushSite } from "../domain/daily-push";

const noStore = { "Cache-Control": "no-store" };
const respond = (data: object, status = 200) => Response.json(data, { status, headers: noStore });
const fail = (error: string, status: number) => respond({ error }, status);
const maxBody = 1600;

export function dailyPushPublicKey(siteId: string) {
  if (siteId === dailyPushSite && process.env.CRON_SECRET) return vapidKeys()?.publicKey;
}

export async function changeDailySubscription(request: Request) {
  if (!sameOrigin(request)) return fail("Origen no permitido.", 403);
  const site = await getSiteForHost(request.headers.get("host") ?? "", "");
  if (site?.id !== dailyPushSite || !site.products?.advice) return fail("Sitio no encontrado.", 404);
  if (request.method === "PUT" && !dailyPushPublicKey(site.id)) return fail("Los avisos todavía no están disponibles.", 503);
  if (Number(request.headers.get("content-length")) > maxBody) return fail("Suscripción demasiado larga.", 413);

  let subscription;
  try {
    const body = await request.text();
    if (body.length > maxBody) return fail("Suscripción demasiado larga.", 413);
    subscription = cleanSubscription(JSON.parse(body));
    if (!subscription || !allowedPushEndpoint(subscription.endpoint)) return fail("Suscripción inválida.", 400);
    subscription.endpoint = new URL(subscription.endpoint).href;
    const key = applicationServerKey(subscription.p256dh);
    if (key.length !== 65 || key[0] !== 4 || applicationServerKey(subscription.auth).length !== 16) return fail("Claves de suscripción inválidas.", 400);
    ECDH.convertKey(Buffer.from(key), "prime256v1");
  } catch {
    return fail("Suscripción inválida.", 400);
  }

  try {
    if (request.method === "PUT") await saveDailySubscription(subscription);
    else await deleteDailySubscription(subscription);
    return new Response(null, { status: 204, headers: noStore });
  } catch {
    console.error("[advice] could not update push subscription");
    return fail("No se pudo guardar el cambio. Probá de nuevo.", 500);
  }
}

export async function runDailyPush(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !equal(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return fail("Acceso no autorizado.", 401);
  const keys = vapidKeys();
  if (!keys) return fail("Faltan las claves VAPID.", 503);
  try {
    const site = await getSite(dailyPushSite);
    if (!site?.products?.advice) return respond({ skipped: "site_unavailable" });
    const result = await deliverDailyPush(keys, new Date());
    if (result.failed) console.warn("[advice] daily push failed for devices:", result.failed);
    return respond(result);
  } catch {
    console.error("[advice] daily push could not complete");
    return fail("No se pudo completar el envío.", 500);
  }
}
