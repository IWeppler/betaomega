import { nameKey } from "./catalog.ts";

// What the public site of a music site knows and decides, with no browser and no server: the catalogue it shows, the lyrics, the queue, the
// related songs and the search. Shared by the pages, the player and the tests.

export type PublicCategory = { id: string; name: string; slug: string };
/**
 * A published song as the site shows it. Never its audio's path: the player asks the server for each song (docs/ROADMAP.md, M1, download
 * protection). `cover` is already resolved: the song's own, else its album's, else "".
 */
export type PublicTrack = {
  id: string; slug: string; title: string; artist: string; album: string; albumId: string; trackNumber: number | null; cover: string;
  durationSeconds: number; categoryIds: string[];
};
/** `topIds`: the most played songs of the last weeks, the most played first (empty until there are plays). */
export type PublicCatalog = { categories: PublicCategory[]; tracks: PublicTrack[]; topIds: string[] };

// Lyrics. Plain text, or LRC: each line starts with its time, "[01:23.45]Line" (several times for a repeated line). Tags such as [ar:Name] and
// [offset:+200] are skipped. A line with times but no words ("[02:10.00]") is a pause, drawn as a note.

export type LyricLine = { time: number | null; text: string };
export type Lyrics = { synced: boolean; lines: LyricLine[] };

const timeTag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const metaTag = /^\[[a-z]+:[^\]]*\]\s*$/i;

/** The lines of a song's lyrics, with their times when it has them (synced) or without (plain text, blank lines kept as spacing). */
export function parseLyrics(text: string): Lyrics {
  const raw = text.replace(/\r\n?/g, "\n").split("\n");
  const timed: LyricLine[] = [];
  for (const line of raw) {
    const stamps = [...line.matchAll(timeTag)];
    if (!stamps.length || !line.trimStart().startsWith("[")) continue;
    const words = line.replace(timeTag, "").trim();
    for (const [, minutes, seconds, fraction] of stamps) {
      timed.push({ time: Number(minutes) * 60 + Number(seconds) + (fraction ? Number(`0.${fraction}`) : 0), text: words });
    }
  }
  if (timed.length) return { synced: true, lines: timed.sort((a, b) => a.time! - b.time!) };
  const lines = raw.filter(line => !metaTag.test(line.trim())).map(line => ({ time: null, text: line.trim() }));
  while (lines.length && !lines[0].text) lines.shift();
  while (lines.length && !lines.at(-1)!.text) lines.pop();
  return { synced: false, lines };
}

/** The line being sung at `seconds`: the last one whose time has come, or -1 before the first. A tenth early, so the eye arrives with the voice. */
export function activeLine(lines: readonly LyricLine[], seconds: number) {
  let found = -1;
  for (let n = 0; n < lines.length; n += 1) {
    const time = lines[n].time;
    if (time === null || time > seconds + 0.1) break;
    found = n;
  }
  return found;
}

// The queue. One list of ids plays in order; shuffle plays a reordered copy that starts with the song chosen.

export type Repeat = "off" | "all" | "one";
export const repeatModes: readonly Repeat[] = ["off", "all", "one"];
export const nextRepeat = (repeat: Repeat): Repeat => repeatModes[(repeatModes.indexOf(repeat) + 1) % repeatModes.length];

/** What plays when a song ends by itself: the same one (repeat one), the next, the first again (repeat all) or nothing (null). */
export function nextOnEnd(length: number, index: number, repeat: Repeat): number | null {
  if (!length) return null;
  if (repeat === "one") return index;
  if (index + 1 < length) return index + 1;
  return repeat === "all" ? 0 : null;
}

/** «Next» pressed: the next song, round to the first at the end, as a music app does. */
export const nextOnSkip = (length: number, index: number) => (length ? (index + 1) % length : 0);

/** «Previous» pressed: back to the start of the song after three seconds of it, else the previous song (round to the last). */
export function previousOnSkip(length: number, index: number, seconds: number): { index: number; restart: boolean } {
  if (seconds > 3 || length <= 1) return { index, restart: true };
  return { index: (index - 1 + length) % length, restart: false };
}

/** The ids in a random order, `first` (when given and present) at the start. `random` is Math.random but can be fixed in tests. */
export function shuffled(ids: readonly string[], first?: string, random = Math.random) {
  const rest = ids.filter(id => id !== first);
  for (let n = rest.length - 1; n > 0; n -= 1) {
    const pick = Math.floor(random() * (n + 1));
    [rest[n], rest[pick]] = [rest[pick], rest[n]];
  }
  return first !== undefined && ids.includes(first) ? [first, ...rest] : rest;
}

/** How long a song has to sound before it counts as heard: 30 seconds, or half of a shorter song. The server checks the same rule. */
export const playThreshold = (durationSeconds: number) => Math.min(30, Math.max(1, durationSeconds / 2));

// Lists.

/** The songs that go with `seed`: those sharing more of its categories first, then those of its album; never the seed itself. */
export function relatedTracks(seed: PublicTrack | undefined, tracks: readonly PublicTrack[], limit = 8) {
  if (!seed) return [];
  const scored = tracks
    .filter(track => track.id !== seed.id)
    .map(track => ({ track, score: track.categoryIds.filter(id => seed.categoryIds.includes(id)).length * 2 + (track.albumId === seed.albumId ? 1 : 0) }))
    .filter(item => item.score > 0);
  return scored.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title, "es")).slice(0, limit).map(item => item.track);
}

/** The songs whose title, artist, album or categories contain the search, ignoring case and accents. An empty search finds nothing. */
export function searchTracks(tracks: readonly PublicTrack[], categories: readonly PublicCategory[], query: string) {
  const key = nameKey(query);
  if (!key) return [];
  const names = new Map(categories.map(category => [category.id, nameKey(category.name)]));
  return tracks.filter(track =>
    [track.title, track.artist, track.album].some(text => nameKey(text).includes(key))
    || track.categoryIds.some(id => names.get(id)?.includes(key)));
}

/** The songs of the site in the order of their albums (by number, then by title). */
export const albumOrder = (tracks: readonly PublicTrack[]) =>
  [...tracks].sort((a, b) => a.album.localeCompare(b.album, "es") || (a.trackNumber ?? Infinity) - (b.trackNumber ?? Infinity) || a.title.localeCompare(b.title, "es"));

/** The greeting at the top of the home page, by the hour of the day (0–23). */
export const greeting = (hour: number) => (hour >= 5 && hour < 12 ? "Buen día" : hour >= 12 && hour < 20 ? "Buenas tardes" : "Buenas noches");

/** "1 canción", "12 canciones". */
export const songCount = (n: number) => (n === 1 ? "1 canción" : `${n} canciones`);

/**
 * Without an account a song plays as a demo: its first 20 seconds, then an invitation to sign up (decided on 2026-12-07). The server says so
 * with each song's address; the player stops there.
 */
export const demoSeconds = 20;
/** The demo of a song: 20 seconds, or the whole of a shorter one (null: no limit). */
export const demoLimit = (durationSeconds: number) => (durationSeconds > demoSeconds ? demoSeconds : null);

// Karaoke. A line carries the time it starts; its words fill in as it is sung. Without times per word, the line's sung span is spread over its
// words by their length: close to the voice, and exact at the start of every line, which is what the panel's tap tool records.

export type TimedWord = { text: string; start: number; end: number };

/** About how long a line is sung, by its letters: for a line followed by a long instrumental, so its words do not fill over the music. */
const sungSeconds = (letters: number) => Math.max(1, letters * 0.16 + 0.4);

/** The words of line `n` with the seconds each one fills in. Empty for a pause or an untimed line. */
export function lineWords(lines: readonly LyricLine[], n: number): TimedWord[] {
  const line = lines[n];
  if (!line || line.time === null) return [];
  const words = line.text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const letters = words.join(" ").length;
  const next = lines.slice(n + 1).find(item => item.time !== null)?.time ?? null;
  const gap = next === null ? sungSeconds(letters) : Math.max(0.3, next - line.time);
  const span = gap > 8 ? Math.min(gap * 0.95, sungSeconds(letters)) : gap * 0.95;
  const weights = words.map(word => word.length + 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let start = line.time;
  return words.map((text, index) => {
    const end = start + span * weights[index] / total;
    const word = { text, start, end };
    start = end;
    return word;
  });
}

/** How much of a word is sung at `seconds`, from 0 to 1. */
export const wordFill = (word: TimedWord, seconds: number) =>
  word.end <= word.start ? (seconds >= word.start ? 1 : 0) : Math.min(1, Math.max(0, (seconds - word.start) / (word.end - word.start)));

/** "[01:23.45]": a line's time as LRC writes it. */
export function lrcStamp(seconds: number) {
  const hundredths = Math.max(0, Math.round(seconds * 100));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `[${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths % 6000 / 100))}.${pad(hundredths % 100)}]`;
}

/** The lines as LRC, one per row, in order of time; untimed lines are left out (only the tool writes this, once every line is marked). */
export const formatLrc = (lines: readonly LyricLine[]) =>
  lines.filter(line => line.time !== null).sort((a, b) => a.time! - b.time!).map(line => `${lrcStamp(line.time!)}${line.text}`).join("\n");

/** The words alone, as the person reads and edits them: no times, a blank row where the song pauses. */
export function plainLyrics(text: string) {
  const lyrics = parseLyrics(text);
  return lyrics.lines.map(line => line.text).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// The panel's sync tool. The person writes the words, one sung phrase per row (a blank row where the voice rests), then plays the song and
// taps once as each row starts. A row is a line of the lyrics with the time it was tapped, or null while it waits.

export type SyncRow = LyricLine;

/** The rows of stored lyrics (LRC or plain words): blank rows never two in a row, never at the edges. */
export function syncRows(text: string): SyncRow[] {
  const rows: SyncRow[] = [];
  for (const line of parseLyrics(text).lines) {
    if (!line.text && (!rows.length || !rows.at(-1)!.text)) continue;
    rows.push({ time: line.time, text: line.text });
  }
  while (rows.length && !rows.at(-1)!.text) rows.pop();
  return rows;
}

/**
 * The rows after the words were edited. While the number of rows stays the same each keeps its time (a word fixed in a row does not undo the
 * sync); a row added or removed shifts every row after it, so then the times are dropped and the song is synced again.
 */
export function editRows(words: string, previous: readonly SyncRow[]): SyncRow[] {
  const rows = syncRows(words.replace(/^\s*\[[^\]]*\]/gm, "")).map(row => ({ time: null, text: row.text })) as SyncRow[];
  return rows.length === previous.length ? rows.map((row, n) => ({ ...row, time: previous[n].time })) : rows;
}

/** What the song stores: LRC once every row has its time; until then the words alone, so a half-done sync never loses a row. */
export const lyricsValue = (rows: readonly SyncRow[]) =>
  rows.length && rows.every(row => row.time !== null) ? formatLrc(rows) : rows.map(row => row.text).join("\n");

/** Tapping row `n` at `seconds`: it takes that time and every row after it waits again, so the times always go forward. */
export const markRow = (rows: readonly SyncRow[], n: number, seconds: number): SyncRow[] =>
  rows.map((row, index) => (index < n ? row : { ...row, time: index === n ? Math.round(seconds * 100) / 100 : null }));
