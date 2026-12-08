import assert from "node:assert/strict";
import { test } from "node:test";
import type { Catalog, Track } from "./catalog.ts";
import { cleanDemoEvent, demoBySong, fillDays, isReportRange, mostSaved, rankings, share, unheard, type MetricsReport } from "./metrics.ts";

const ids = { a: "0b7c2f8e-3a41-4c55-9f2e-1d2a3b4c5d61", b: "0b7c2f8e-3a41-4c55-9f2e-1d2a3b4c5d62", c: "0b7c2f8e-3a41-4c55-9f2e-1d2a3b4c5d63", gone: "0b7c2f8e-3a41-4c55-9f2e-1d2a3b4c5d69" };
const track = (id: string, title: string, over: Partial<Track> = {}): Track => ({
  id, albumId: "al", trackNumber: null, title, slug: title, durationSeconds: 180, audioPath: "x", categoryIds: [], cover: "", lyrics: "", published: true, revision: 1, ...over,
});
const catalog: Catalog = {
  artists: [{ id: "ar", name: "Coro" } as Catalog["artists"][number]],
  albums: [{ id: "al", artistId: "ar", title: "Primero", slug: "primero", cover: "", year: null, revision: 1 }],
  categories: [{ id: "h", name: "Himnos", slug: "himnos", position: 1, revision: 1 }, { id: "t", name: "Traducciones", slug: "traducciones", position: 2, revision: 1 }],
  tracks: [track(ids.a, "Alba", { trackNumber: 1 }), track(ids.b, "Brisa", { trackNumber: 2 }), track(ids.c, "Cielo", { trackNumber: 3 }), track("d", "Borrador", { published: false })],
};
const report = (over: Partial<MetricsReport> = {}): MetricsReport => ({
  today: "2026-12-08", days: 7,
  totals: { plays: 9, listeners: 4, accounts: 2, newFavorites: 1, favorites: 3 },
  daily: [],
  tracks: [
    { id: ids.a, plays: 3, listeners: 3, allTime: 10, favorites: 1 },
    { id: ids.b, plays: 3, listeners: 1, allTime: 3, favorites: 2 },
    { id: ids.c, plays: 0, listeners: 0, allTime: 4, favorites: 0 },
    { id: ids.gone, plays: 5, listeners: 5, allTime: 5, favorites: 5 },
  ],
  albums: [{ id: "al", plays: 6, listeners: 3 }],
  categories: [{ id: "h", plays: 2, listeners: 2 }, { id: "t", plays: 6, listeners: 3 }],
  demo: { demos: 10, invites: 6, signups: 2, signins: 1, tracks: [{ id: ids.a, demos: 4, invites: 3, accounts: 2 }, { id: ids.b, demos: 6, invites: 3, accounts: 1 }, { id: ids.gone, demos: 9, invites: 0, accounts: 0 }] },
  ...over,
});

test("el gráfico tiene un día por cada día del período, con cero donde no hubo escuchas", () => {
  const days = fillDays({ today: "2026-12-01", days: 3, daily: [{ day: "2026-11-30", plays: 4, listeners: 2 }] });
  assert.deepEqual(days, [
    { day: "2026-11-29", plays: 0, listeners: 0 },
    { day: "2026-11-30", plays: 4, listeners: 2 },
    { day: "2026-12-01", plays: 0, listeners: 0 },
  ]);
});

test("las más escuchadas van por escuchas, después por oyentes, y no muestran lo que ya no está en el catálogo", () => {
  const ranked = rankings(report(), catalog);
  assert.deepEqual(ranked.tracks.map(row => row.name), ["Alba", "Brisa"]);
  assert.equal(ranked.tracks[0].detail, "Primero");
  assert.deepEqual(ranked.albums.map(row => [row.name, row.detail]), [["Primero", "Coro"]]);
  assert.deepEqual(ranked.categories.map(row => row.name), ["Traducciones", "Himnos"]);
});

test("las canciones sin escuchas son las publicadas que nadie escuchó en el período, en el orden del catálogo", () => {
  assert.deepEqual(unheard(report(), catalog).map(item => item.title), ["Cielo"]);
});

test("las más guardadas cuentan las favoritas de hoy y dejan afuera las canciones borradas", () => {
  assert.deepEqual(mostSaved(report(), catalog).map(row => [row.name, row.favorites]), [["Brisa", 2], ["Alba", 1]]);
});

test("un porcentaje sin base es un guion, no un cero", () => {
  assert.equal(share(1, 3), 33);
  assert.equal(share(2, 3), 67);
  assert.equal(share(0, 0), null);
});

test("la demo por canción dice cuántos la probaron y qué parte volvió con una cuenta", () => {
  const rows = demoBySong(report(), catalog);
  assert.deepEqual(rows.map(row => [row.name, row.demos, row.rate]), [["Brisa", 6, 17], ["Alba", 4, 50]]);
});

test("el sitio solo puede avisar que se abrió la invitación o que alguien volvió de ella, con una canción válida", () => {
  assert.deepEqual(cleanDemoEvent({ kind: "invite", trackId: ids.a }), { kind: "invite", trackId: ids.a });
  assert.deepEqual(cleanDemoEvent({ kind: "return", trackId: ids.b, extra: 1 }), { kind: "return", trackId: ids.b });
  assert.throws(() => cleanDemoEvent({ kind: "demo", trackId: ids.a }));
  assert.throws(() => cleanDemoEvent({ kind: "signup", trackId: ids.a }));
  assert.throws(() => cleanDemoEvent({ kind: "invite", trackId: "1; drop" }));
  assert.throws(() => cleanDemoEvent(null));
  assert.throws(() => cleanDemoEvent([]));
});

test("el período solo puede ser de 7, 30 o 90 días", () => {
  assert.ok(isReportRange(30));
  assert.ok(!isReportRange(31));
  assert.ok(!isReportRange("30"));
});
