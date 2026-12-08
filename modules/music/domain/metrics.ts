// The panel's metrics of a music site: plays, listeners, favourites and how the demo turns into accounts. Pure: the API, the screen and the tests.
import { isMusicId, sortTracks, type Catalog } from "./catalog.ts";

export const reportRanges = [7, 30, 90] as const;
export type ReportRange = (typeof reportRanges)[number];
export const isReportRange = (value: unknown): value is ReportRange => (reportRanges as readonly unknown[]).includes(value);

/** The return address of the demo's invitation carries the song under this name, so the site knows where the person came from. */
export const demoReturnParam = "desde-demo";

export type DayRow = { day: string; plays: number; listeners: number };
export type Heard = { id: string; plays: number; listeners: number };
/** The answer of music_metrics_report. `daily` only has the days with plays; `tracks` has every song of the site. */
export type MetricsReport = {
  today: string;
  days: number;
  totals: { plays: number; listeners: number; accounts: number; newFavorites: number; favorites: number };
  daily: DayRow[];
  tracks: (Heard & { allTime: number; favorites: number })[];
  albums: Heard[];
  categories: Heard[];
  demo: { demos: number; invites: number; signups: number; signins: number; tracks: { id: string; demos: number; invites: number; accounts: number }[] };
};

/** One line of a ranking, ready to show: the name of what was heard and its figures. */
export type Ranked = Heard & { name: string; detail: string };

/** "2026-11-03" moved by `delta` days, as calendar arithmetic (UTC), so time zones do not matter. */
export function shiftDay(day: string, delta: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** One row per day of the range, oldest first, with zeros where nothing was heard. */
export function fillDays(report: Pick<MetricsReport, "today" | "days" | "daily">): DayRow[] {
  const byDay = new Map(report.daily.map(row => [row.day, row]));
  return Array.from({ length: report.days }, (_, n) => {
    const day = shiftDay(report.today, n - report.days + 1);
    return byDay.get(day) ?? { day, plays: 0, listeners: 0 };
  });
}

/** Most played first; on a tie, more listeners, then the name. Rows of things no longer in the catalogue are left out. */
function rank(rows: Heard[], names: Map<string, { name: string; detail: string }>): Ranked[] {
  return rows
    .filter(row => row.plays > 0 && names.has(row.id))
    .map(row => ({ ...row, ...names.get(row.id)! }))
    .sort((a, b) => b.plays - a.plays || b.listeners - a.listeners || a.name.localeCompare(b.name, "es"));
}

/** The rankings of songs, albums and categories of the period, named from the catalogue. */
export function rankings(report: MetricsReport, catalog: Catalog) {
  const artists = new Map(catalog.artists.map(artist => [artist.id, artist.name]));
  const albums = new Map(catalog.albums.map(album => [album.id, { name: album.title, detail: artists.get(album.artistId) ?? "" }]));
  const tracks = new Map(catalog.tracks.map(track => [track.id, { name: track.title, detail: albums.get(track.albumId)?.name ?? "" }]));
  const categories = new Map(catalog.categories.map(category => [category.id, { name: category.name, detail: "" }]));
  return { tracks: rank(report.tracks, tracks), albums: rank(report.albums, albums), categories: rank(report.categories, categories) };
}

/** Published songs nobody heard in the period, in the catalogue's order: the ones people are not finding. */
export function unheard(report: MetricsReport, catalog: Catalog) {
  const heard = new Set(report.tracks.filter(row => row.plays > 0).map(row => row.id));
  return sortTracks(catalog.tracks.filter(track => track.published && !heard.has(track.id)), catalog.albums);
}

/** The songs most saved as favourites (all time, as they are now), with how many of the period's listeners that is. */
export function mostSaved(report: MetricsReport, catalog: Catalog) {
  const titles = new Map(catalog.tracks.map(track => [track.id, track.title]));
  return report.tracks
    .filter(row => row.favorites > 0 && titles.has(row.id))
    .map(row => ({ id: row.id, name: titles.get(row.id)!, favorites: row.favorites, listeners: row.listeners }))
    .sort((a, b) => b.favorites - a.favorites || a.name.localeCompare(b.name, "es"));
}

/** `part` out of `whole` as a whole percentage, or null when there is nothing to divide (shown as a dash, never as 0 %). */
export function share(part: number, whole: number) {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

/** The demo, song by song: how many tried it, reached its end and came back with an account. Most tried first. */
export function demoBySong(report: MetricsReport, catalog: Catalog) {
  const titles = new Map(catalog.tracks.map(track => [track.id, track.title]));
  return report.demo.tracks
    .filter(row => titles.has(row.id))
    .map(row => ({ ...row, name: titles.get(row.id)!, rate: share(row.accounts, row.demos) }))
    .sort((a, b) => b.demos - a.demos || b.accounts - a.accounts || a.name.localeCompare(b.name, "es"));
}

/** What the public site may report about a demo: its invitation opened, or the person came back from it with an account. Throws on anything else. */
export type DemoEvent = { kind: "invite" | "return"; trackId: string };

export function cleanDemoEvent(value: unknown): DemoEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Evento inválido.");
  const data = value as Record<string, unknown>;
  if (data.kind !== "invite" && data.kind !== "return") throw new Error("Evento inválido.");
  if (!isMusicId(data.trackId)) throw new Error("Canción inválida.");
  return { kind: data.kind, trackId: data.trackId };
}
