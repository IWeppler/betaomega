import assert from "node:assert/strict";
import test from "node:test";
import { adviceDay, type AdviceBook } from "./advice.ts";
import { allowedPushEndpoint, cardForDay, dailyPushPayload } from "./daily-push.ts";

test("el Zanshei avanza al cambiar el día en Buenos Aires", () => {
  const book: AdviceBook = { revision: 1, chapterName: "Zanshei", chapters: [{ number: 1, items: ["I. Uno", "II. Dos"] }] };
  const before = adviceDay(new Date("2026-12-14T02:59:59Z"));
  const after = adviceDay(new Date("2026-12-14T03:00:00Z"));
  assert.equal(before, "2026-12-13");
  assert.equal(after, "2026-12-14");
  assert.notDeepEqual(cardForDay(book, before), cardForDay(book, after));
  assert.equal(cardForDay({ ...book, chapters: [] }, after), null);
});

test("el aviso conserva el título y recorta el texto sin partir caracteres", () => {
  const text = "🌿".repeat(181);
  const day = "2026-12-14";
  assert.deepEqual(JSON.parse(dailyPushPayload({ label: "Zanshei 001 · I", text }, day)), {
    title: "Zanshei 001 · I", body: "🌿".repeat(179) + "…", tag: "zanshei-2026-12-14",
  });
});

test("el envío admite solo destinos HTTPS de proveedores push conocidos", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/token",
    "https://updates.push.services.mozilla.com/wpush/v2/token",
    "https://web.push.apple.com/token",
    "https://wns2-par02p.notify.windows.com/w/?token=1",
  ]) assert.equal(allowedPushEndpoint(endpoint), true, endpoint);
  for (const endpoint of [
    "https://fcm.googleapis.com/other/token",
    "https://fcm.googleapis.com.ejemplo.com/fcm/send/token",
    "https://web.push.apple.com@127.0.0.1/token",
    "https://web.push.apple.com:8443/token",
    "http://web.push.apple.com/token",
  ]) assert.equal(allowedPushEndpoint(endpoint), false, endpoint);
});
