// The catalogue of a music site (Hāzsheiel): artists, albums, categories and songs. Pure code shared by the panel, the API and the public site.
// Artist and album are stored even while there is only one of each (docs/ROADMAP.md, M1), so adding another needs no migration.

export const musicLimits = { name: 80, title: 120, trackNumber: 999, duration: 7200, categories: 12, minYear: 1900, maxYear: 2100, lyrics: 20000 } as const;

export type Artist = { id: string; name: string; slug: string; revision: number };
export type Album = { id: string; artistId: string; title: string; slug: string; cover: string; year: number | null; revision: number };
export type Category = { id: string; name: string; slug: string; position: number; revision: number };
/** A song. `published` ones need their audio; a draft may wait for it. `cover` is its own picture ("" uses the album's); `lyrics` may be LRC. */
export type Track = {
  id: string; albumId: string; trackNumber: number | null; title: string; slug: string; durationSeconds: number | null;
  audioPath: string | null; categoryIds: string[]; cover: string; lyrics: string; published: boolean; revision: number;
};
export type Catalog = { artists: Artist[]; albums: Album[]; categories: Category[]; tracks: Track[] };

/**
 * What the panel sends for a song. Artist, album and categories travel by name: the server finds each by its name (ignoring case and accents)
 * or creates it, so the form can offer a combobox that also creates.
 */
export type TrackInput = {
  title: string; artistName: string; albumTitle: string; trackNumber: number | null; categoryNames: string[];
  audioPath: string | null; durationSeconds: number | null; cover: string; lyrics: string; published: boolean;
};
export type AlbumInput = { title: string; artistName: string; year: number | null; cover: string };
export type CategoryInput = { name: string };

export class MusicValidationError extends Error {}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isMusicId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);

const oneLine = (value: unknown) => (typeof value === "string" ? value : "").replace(/\s+/g, " ").trim();

/** How names are compared: "Himnos", "himnos " and "HIMNOS" are the same category, and so are "Traducción" and "traduccion". */
export const nameKey = (value: string) => oneLine(value).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es");

/** The stored spelling of a typed name when one already exists, so the same category or album is never created twice; else the typed one, cleaned. */
export function canonicalName(typed: string, existing: readonly string[]) {
  const key = nameKey(typed);
  return existing.find(name => nameKey(name) === key) ?? oneLine(typed);
}

/** The names without repeats (by nameKey), in the order given, and without empty ones. */
export function distinctNames(names: readonly string[]) {
  const seen = new Set<string>();
  return names.map(oneLine).filter(name => {
    const key = nameKey(name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The address of a name: lower case, no accents, words joined by hyphens. "¿Quién es Él?" → "quien-es-el". */
export function slugify(text: string, fallback = "cancion") {
  const slug = nameKey(text).replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return slug || fallback;
}

/** A slug not in `taken`: the base, or the base with -2, -3… */
export function uniqueSlug(base: string, taken: ReadonlySet<string>) {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** The audio formats the bucket takes, with the type each file is stored with. */
export const audioFormats = [
  { extension: "mp3", type: "audio/mpeg", accepts: ["audio/mpeg", "audio/mp3"] },
  { extension: "m4a", type: "audio/mp4", accepts: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"] },
] as const;
export type AudioExtension = (typeof audioFormats)[number]["extension"];
/** 30 MB: a song of 10 minutes at 320 kbps still fits; the recommended 128–160 kbps take about a tenth of that per minute. */
export const maxAudioBytes = 30 * 1024 * 1024;

/** The format of a file chosen in the panel, by its type or, when the browser gives none, by its name. Null when it is not MP3 or M4A. */
export function audioFormatOf(file: { name: string; type: string }) {
  const byType = audioFormats.find(format => (format.accepts as readonly string[]).includes(file.type));
  if (byType) return byType;
  const extension = file.name.toLowerCase().split(".").pop();
  return file.type ? null : audioFormats.find(format => format.extension === extension) ?? null;
}
export const audioFormatFor = (extension: string) => audioFormats.find(format => format.extension === extension) ?? null;

/** Where a song's audio lives in the bucket: the site's folder and a random name, never what the person called the file. */
export const audioPathFor = (siteId: string, id: string, extension: AudioExtension) => `${siteId}/${id}.${extension}`;
export const isAudioPathOf = (siteId: string, path: unknown): path is string =>
  typeof path === "string" && path.startsWith(`${siteId}/`) && /^[a-z0-9-]+\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp3|m4a)$/.test(path);

/** "3:05", or "1:02:07" past the hour. */
export function formatDuration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const wholeOrNull = (value: unknown, min: number, max: number, message: string) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new MusicValidationError(message);
  return n;
};

const checkLength = (value: string, max: number, what: string) => {
  if (value.length > max) throw new MusicValidationError(`${what} puede tener hasta ${max} letras.`);
  return value;
};

/** An uploaded picture's address (ImageField), or "" for none. */
function cleanCover(value: unknown) {
  const cover = typeof value === "string" ? value.trim() : "";
  if (cover && !/^\/api\/images\/[\w/-]+\.webp$/.test(cover)) throw new MusicValidationError("La portada no es válida. Volvé a subirla.");
  return cover;
}

/** A song as the panel sent it, cleaned and checked against `siteId`'s folder. Throws a message written for the person. */
export function cleanTrackInput(value: unknown, siteId: string): TrackInput {
  const raw = (value ?? {}) as Record<string, unknown>;
  const title = checkLength(oneLine(raw.title), musicLimits.title, "El título");
  const artistName = checkLength(oneLine(raw.artistName), musicLimits.name, "El nombre del artista");
  const albumTitle = checkLength(oneLine(raw.albumTitle), musicLimits.title, "El título del álbum");
  if (!title) throw new MusicValidationError("Falta el título de la canción.");
  if (!artistName) throw new MusicValidationError("Falta el artista.");
  if (!albumTitle) throw new MusicValidationError("Falta el álbum.");
  const categoryNames = distinctNames(Array.isArray(raw.categoryNames) ? raw.categoryNames.filter((name): name is string => typeof name === "string") : []);
  if (categoryNames.length > musicLimits.categories) throw new MusicValidationError(`Una canción puede estar en hasta ${musicLimits.categories} categorías.`);
  for (const name of categoryNames) checkLength(name, musicLimits.name, `La categoría «${name.slice(0, 20)}…»`);
  const trackNumber = wholeOrNull(raw.trackNumber, 1, musicLimits.trackNumber, `El número de la canción va de 1 a ${musicLimits.trackNumber}.`);
  const audioPath = raw.audioPath === null || raw.audioPath === undefined || raw.audioPath === "" ? null : raw.audioPath;
  if (audioPath !== null && !isAudioPathOf(siteId, audioPath)) throw new MusicValidationError("El audio no es de este sitio. Volvé a subirlo.");
  const durationSeconds = wholeOrNull(raw.durationSeconds, 1, musicLimits.duration, "No se pudo leer la duración del audio. Probá con otro archivo.");
  const published = raw.published === true;
  if (published && (!audioPath || durationSeconds === null)) throw new MusicValidationError("Para publicar la canción, subí su audio.");
  // Lyrics keep their lines (and LRC times); only the line ends are made the same and the edges trimmed.
  const lyrics = (typeof raw.lyrics === "string" ? raw.lyrics : "").replace(/\r\n?/g, "\n").trim();
  if (lyrics.length > musicLimits.lyrics) throw new MusicValidationError(`La letra puede tener hasta ${musicLimits.lyrics} letras.`);
  return { title, artistName, albumTitle, trackNumber, categoryNames, audioPath, durationSeconds: audioPath ? durationSeconds : null, cover: cleanCover(raw.cover), lyrics, published };
}

/** An album as the panel sent it, cleaned and checked. */
export function cleanAlbumInput(value: unknown): AlbumInput {
  const raw = (value ?? {}) as Record<string, unknown>;
  const title = checkLength(oneLine(raw.title), musicLimits.title, "El título del álbum");
  const artistName = checkLength(oneLine(raw.artistName), musicLimits.name, "El nombre del artista");
  if (!title) throw new MusicValidationError("Falta el título del álbum.");
  if (!artistName) throw new MusicValidationError("Falta el artista.");
  const year = wholeOrNull(raw.year, musicLimits.minYear, musicLimits.maxYear, `El año va de ${musicLimits.minYear} a ${musicLimits.maxYear}.`);
  return { title, artistName, year, cover: cleanCover(raw.cover) };
}

/** A category as the panel sent it, cleaned and checked. */
export function cleanCategoryInput(value: unknown): CategoryInput {
  const name = checkLength(oneLine(((value ?? {}) as Record<string, unknown>).name), musicLimits.name, "El nombre de la categoría");
  if (!name) throw new MusicValidationError("Falta el nombre de la categoría.");
  return { name };
}

/** How many songs each category has, by id (every category is in the result, with 0 when empty). */
export function tracksPerCategory(catalog: Pick<Catalog, "categories" | "tracks">) {
  const counts = Object.fromEntries(catalog.categories.map(category => [category.id, 0])) as Record<string, number>;
  for (const track of catalog.tracks) for (const id of track.categoryIds) if (id in counts) counts[id] += 1;
  return counts;
}

/** The categories in the order the owner gave them, then by name. */
export const sortCategories = (categories: readonly Category[]) =>
  [...categories].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "es"));

/** The songs of the panel's list: by album, then by number (unnumbered last), then by title. */
export const sortTracks = (tracks: readonly Track[], albums: readonly Album[]) => {
  const albumTitle = new Map(albums.map(album => [album.id, album.title]));
  return [...tracks].sort((a, b) =>
    (albumTitle.get(a.albumId) ?? "").localeCompare(albumTitle.get(b.albumId) ?? "", "es")
    || (a.trackNumber ?? Infinity) - (b.trackNumber ?? Infinity)
    || a.title.localeCompare(b.title, "es"));
};

/** The songs that match a search (title, ignoring case and accents) and a category ("" for every one). */
export function filterTracks(tracks: readonly Track[], { query, categoryId }: { query: string; categoryId: string }) {
  const key = nameKey(query);
  return tracks.filter(track => (!key || nameKey(track.title).includes(key)) && (!categoryId || track.categoryIds.includes(categoryId)));
}
