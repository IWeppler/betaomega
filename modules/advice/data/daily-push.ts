import "server-only";
import { siteTable } from "@/platform/db";
import { sendWebPush, vapidKeys } from "@/platform/notifications/server";
import { adviceDay } from "../domain/advice";
import { dailyPushPayload, dailyPushSite } from "../domain/daily-push";
import { dailyAdviceCard } from "./advice-book";

type Subscription = { endpoint: string; p256dh: string; auth: string };
type SubscriptionRow = Subscription & { id: string };
const subscriptions = siteTable<SubscriptionRow>("advice_push_subscriptions", dailyPushSite, "Falta la tabla de suscripciones de Yakuchil.");
const batchSize = 40;

export function saveDailySubscription(subscription: Subscription) {
  return subscriptions("on_conflict=site_id,endpoint&select=id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(subscription),
  });
}

export function deleteDailySubscription({ endpoint, auth }: Subscription) {
  return subscriptions(`endpoint=eq.${encodeURIComponent(endpoint)}&auth=eq.${encodeURIComponent(auth)}`, { method: "DELETE" });
}

export async function deliverDailyPush(keys: NonNullable<ReturnType<typeof vapidKeys>>, now: Date) {
  const day = adviceDay(now);
  const card = await dailyAdviceCard(day);
  if (!card) return { sent: 0, gone: 0, failed: 0, skipped: "no_advice" };
  const payload = dailyPushPayload(card, day);
  const pending = `or=(last_attempt_day.is.null,last_attempt_day.lt.${day})`;
  const totals = { sent: 0, gone: 0, failed: 0 };
  let cursor = "";

  while (true) {
    const candidates = await subscriptions(`select=id&order=id.asc&limit=${batchSize}&${pending}${cursor ? `&id=gt.${cursor}` : ""}`);
    if (!candidates.length) break;
    cursor = candidates[candidates.length - 1].id;
    // Only the invocation that updates a row gets to send it. A timed-out send may already have reached the push service.
    const ids = candidates.map(row => row.id).join(",");
    const claimed = await subscriptions(`id=in.(${ids})&${pending}&select=id,endpoint,p256dh,auth`, {
      method: "PATCH",
      body: JSON.stringify({ last_attempt_day: day, updated_at: new Date().toISOString() }),
    });
    const results = await Promise.all(claimed.map(subscription => sendWebPush(subscription, payload, keys, { ttl: 12 * 3_600, urgency: "normal" })));
    const gone = claimed.filter((_, index) => results[index] === "gone");
    if (gone.length) await subscriptions(`id=in.(${gone.map(row => row.id).join(",")})`, { method: "DELETE" });
    for (const result of results) totals[result] += 1;
    if (candidates.length < batchSize) break;
  }
  return totals;
}
