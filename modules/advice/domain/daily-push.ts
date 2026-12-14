import { adviceCard, adviceCount, type AdviceBook, type AdviceCard } from "./advice.ts";

export const dailyPushSite = "yakuchil";
export const dailyPushPath = "/api/sites/yakuchil/advice/push";
export const dailyAdviceParam = "zanshei";

export function cardForDay(book: AdviceBook, day: string) {
  const count = adviceCount(book);
  const dayIndex = Date.parse(day) / 86_400_000;
  return count ? adviceCard(book, dayIndex % count) : null;
}

// Accept only known browser push services. These URLs will receive a server-side request.
export function allowedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || url.pathname === "/") return false;
    if (url.hostname === "fcm.googleapis.com") return url.pathname.startsWith("/fcm/send/");
    if (url.hostname === "updates.push.services.mozilla.com") return url.pathname.startsWith("/wpush/");
    if (url.hostname === "web.push.apple.com") return true;
    return /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(url.hostname);
  } catch {
    return false;
  }
}

export function dailyPushPayload(card: AdviceCard, day: string) {
  const characters = Array.from(card.text);
  const body = characters.length > 180 ? `${characters.slice(0, 179).join("").trimEnd()}…` : card.text;
  return JSON.stringify({ title: card.label, body, tag: `zanshei-${day}` });
}
