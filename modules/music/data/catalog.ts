import "server-only";
import { siteTable, SupabaseError } from "@/platform/db";
import {
  canonicalName, nameKey, slugify, uniqueSlug, MusicValidationError,
  type Album, type AlbumInput, type Artist, type Catalog, type Category, type CategoryInput, type Track, type TrackInput,
} from "../domain/catalog";

// Server-only access to a music site's catalogue (supabase/schema.sql, «Catálogo de Hāzsheiel»). Every call is scoped to one site.

type ArtistRow = { id: string; name: string; slug: string; revision: number };
type AlbumRow = { id: string; artist_id: string; title: string; slug: string; cover: string; year: number | null; revision: number };
type CategoryRow = { id: string; name: string; slug: string; position: number; revision: number };
type TrackRow = {
  id: string; album_id: string; track_number: number | null; title: string; slug: string; duration_seconds: number | null;
  audio_path: string | null; cover: string; lyrics: string; published: boolean; revision: number;
};
type LinkRow = { track_id: string; category_id: string };

const missing = "Faltan las tablas de música en Supabase. Corré supabase/schema.sql en el SQL Editor.";
const artists = (siteId: string) => siteTable<ArtistRow>("music_artists", siteId, missing);
const albums = (siteId: string) => siteTable<AlbumRow>("music_albums", siteId, missing);
const categories = (siteId: string) => siteTable<CategoryRow>("music_categories", siteId, missing);
const tracks = (siteId: string) => siteTable<TrackRow>("music_tracks", siteId, missing);
const links = (siteId: string) => siteTable<LinkRow>("music_track_categories", siteId, missing);

const artistColumns = "select=id,name,slug,revision";
const albumColumns = "select=id,artist_id,title,slug,cover,year,revision";
const categoryColumns = "select=id,name,slug,position,revision";
const trackColumns = "select=id,album_id,track_number,title,slug,duration_seconds,audio_path,cover,lyrics,published,revision";

/** Somebody else changed or deleted the item since it was read. */
export class MusicConflictError extends Error {}

const toArtist = (row: ArtistRow): Artist => ({ id: row.id, name: row.name, slug: row.slug, revision: row.revision });
const toAlbum = (row: AlbumRow): Album => ({ id: row.id, artistId: row.artist_id, title: row.title, slug: row.slug, cover: row.cover, year: row.year, revision: row.revision });
const toCategory = (row: CategoryRow): Category => ({ id: row.id, name: row.name, slug: row.slug, position: row.position, revision: row.revision });
const toTrack = (row: TrackRow, categoryIds: string[]): Track => ({
  id: row.id, albumId: row.album_id, trackNumber: row.track_number, title: row.title, slug: row.slug, durationSeconds: row.duration_seconds,
  audioPath: row.audio_path, categoryIds, cover: row.cover ?? "", lyrics: row.lyrics ?? "", published: row.published, revision: row.revision,
});

const duplicate = (error: unknown) => error instanceof SupabaseError && error.message.includes("23505");
const stillUsed = (error: unknown) => error instanceof SupabaseError && error.message.includes("23503");

/** The whole catalogue of the site. It is small (tens or hundreds of songs), so the panel reads it at once. */
export async function readCatalog(siteId: string): Promise<Catalog> {
  const [artistRows, albumRows, categoryRows, trackRows, linkRows] = await Promise.all([
    artists(siteId)(`${artistColumns}&order=name.asc`),
    albums(siteId)(`${albumColumns}&order=position.asc,title.asc`),
    categories(siteId)(`${categoryColumns}&order=position.asc,name.asc`),
    tracks(siteId)(`${trackColumns}&order=title.asc&limit=5000`),
    links(siteId)("select=track_id,category_id&limit=20000"),
  ]);
  const byTrack = new Map<string, string[]>();
  for (const link of linkRows) byTrack.set(link.track_id, [...byTrack.get(link.track_id) ?? [], link.category_id]);
  return {
    artists: artistRows.map(toArtist),
    albums: albumRows.map(toAlbum),
    categories: categoryRows.map(toCategory),
    tracks: trackRows.map(row => toTrack(row, byTrack.get(row.id) ?? [])),
  };
}

/** A new slug for `text` among the table's slugs. */
async function freshSlug(read: (query: string) => Promise<{ slug: string }[]>, text: string, fallback: string) {
  const taken = new Set((await read("select=slug&limit=10000")).map(row => row.slug));
  return uniqueSlug(slugify(text, fallback), taken);
}

/**
 * The id of the artist with that name (ignoring case and accents), created when there is none. Two saves creating the same artist at once:
 * the unique index refuses the second, which then reads the first one's.
 */
async function artistId(siteId: string, name: string): Promise<string> {
  const find = async () => (await artists(siteId)(`${artistColumns}&limit=1000`)).find(row => nameKey(row.name) === nameKey(name));
  const found = await find();
  if (found) return found.id;
  try {
    const [row] = await artists(siteId)(artistColumns, { method: "POST", body: JSON.stringify({ name, slug: await freshSlug(artists(siteId), name, "artista") }) });
    return row.id;
  } catch (error) {
    const again = duplicate(error) ? await find() : undefined;
    if (again) return again.id;
    throw error;
  }
}

/** The id of the artist's album with that title, created when there is none (same rule as artistId). */
async function albumId(siteId: string, artist: string, title: string): Promise<string> {
  const find = async () => (await albums(siteId)(`${albumColumns}&artist_id=eq.${artist}&limit=1000`)).find(row => nameKey(row.title) === nameKey(title));
  const found = await find();
  if (found) return found.id;
  try {
    const [row] = await albums(siteId)(albumColumns, { method: "POST", body: JSON.stringify({ artist_id: artist, title, slug: await freshSlug(albums(siteId), title, "album") }) });
    return row.id;
  } catch (error) {
    const again = duplicate(error) ? await find() : undefined;
    if (again) return again.id;
    throw error;
  }
}

/** The ids of the categories with those names, creating the missing ones at the end of the order. */
async function categoryIds(siteId: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const read = () => categories(siteId)(`${categoryColumns}&limit=1000`);
  let rows = await read();
  const wanted = names.map(name => canonicalName(name, rows.map(row => row.name)));
  const absent = wanted.filter(name => !rows.some(row => nameKey(row.name) === nameKey(name)));
  if (absent.length) {
    const taken = new Set(rows.map(row => row.slug));
    let position = Math.max(0, ...rows.map(row => row.position));
    const fresh = absent.map(name => {
      const slug = uniqueSlug(slugify(name, "categoria"), taken);
      taken.add(slug);
      position += 1;
      return { name, slug, position };
    });
    try { await categories(siteId)("select=id", { method: "POST", body: JSON.stringify(fresh) }); } catch (error) { if (!duplicate(error)) throw error; }
    rows = await read();
  }
  return wanted.map(name => rows.find(row => nameKey(row.name) === nameKey(name))?.id).filter((id): id is string => Boolean(id));
}

/** Replaces the song's categories with `ids`. */
async function setCategories(siteId: string, trackId: string, ids: string[]) {
  await links(siteId)(`track_id=eq.${trackId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (ids.length) await links(siteId)("select=track_id", { method: "POST", body: JSON.stringify(ids.map(category_id => ({ track_id: trackId, category_id }))) });
}

const trackRow = (input: TrackInput, album: string) => ({
  album_id: album, track_number: input.trackNumber, title: input.title, duration_seconds: input.durationSeconds,
  audio_path: input.audioPath, cover: input.cover, lyrics: input.lyrics, published: input.published,
});

/** A new song with the id the panel chose, so its undo can delete it. Artist, album and categories are found or created by name. */
export async function createTrack(siteId: string, id: string, input: TrackInput): Promise<Track> {
  const album = await albumId(siteId, await artistId(siteId, input.artistName), input.albumTitle);
  const ids = await categoryIds(siteId, input.categoryNames);
  const slug = await freshSlug(tracks(siteId), input.title, "cancion");
  const [row] = await tracks(siteId)(trackColumns, { method: "POST", body: JSON.stringify({ id, slug, ...trackRow(input, album) }) });
  await setCategories(siteId, id, ids);
  return toTrack(row, ids);
}

/**
 * Saves over `revision` only (docs/PATTERNS.md, pattern 4). The address (slug) stays when the title changes, so shared links keep working.
 * Answers the song and the audio it no longer uses, for the caller to delete.
 */
export async function updateTrack(siteId: string, id: string, revision: number, input: TrackInput): Promise<{ track: Track; replacedAudio: string | null }> {
  const [before] = await tracks(siteId)(`id=eq.${id}&select=audio_path`);
  if (!before) throw new MusicConflictError("Otra persona eliminó esta canción mientras la editabas. Recargá la lista.");
  const album = await albumId(siteId, await artistId(siteId, input.artistName), input.albumTitle);
  const ids = await categoryIds(siteId, input.categoryNames);
  const body = JSON.stringify({ ...trackRow(input, album), revision: revision + 1, updated_at: new Date().toISOString() });
  const rows = await tracks(siteId)(`id=eq.${id}&revision=eq.${revision}&${trackColumns}`, { method: "PATCH", body });
  if (!rows.length) throw new MusicConflictError("Otra persona cambió o eliminó esta canción mientras la editabas. Recargá la lista.");
  await setCategories(siteId, id, ids);
  const replacedAudio = before.audio_path && before.audio_path !== input.audioPath ? before.audio_path : null;
  return { track: toTrack(rows[0], ids), replacedAudio };
}

/** Deletes a song and answers the audio it had, for the caller to delete. Deleting one already gone is not an error. */
export async function deleteTrack(siteId: string, id: string): Promise<string | null> {
  const rows = await tracks(siteId)(`id=eq.${id}&select=audio_path`, { method: "DELETE", headers: { Prefer: "return=representation" } });
  return rows[0]?.audio_path ?? null;
}

/** A new album, found by title: an album that already exists is an error, so two cards never name the same album. */
export async function createAlbum(siteId: string, id: string, input: AlbumInput): Promise<Album> {
  const artist = await artistId(siteId, input.artistName);
  const slug = await freshSlug(albums(siteId), input.title, "album");
  try {
    const [row] = await albums(siteId)(albumColumns, { method: "POST", body: JSON.stringify({ id, artist_id: artist, title: input.title, slug, cover: input.cover, year: input.year }) });
    return toAlbum(row);
  } catch (error) {
    if (duplicate(error)) throw new MusicValidationError(`Ya hay un álbum «${input.title}» de ${input.artistName}.`);
    throw error;
  }
}

/** Saves an album over `revision` only. */
export async function updateAlbum(siteId: string, id: string, revision: number, input: AlbumInput): Promise<Album> {
  const artist = await artistId(siteId, input.artistName);
  const body = JSON.stringify({ artist_id: artist, title: input.title, cover: input.cover, year: input.year, revision: revision + 1, updated_at: new Date().toISOString() });
  try {
    const rows = await albums(siteId)(`id=eq.${id}&revision=eq.${revision}&${albumColumns}`, { method: "PATCH", body });
    if (!rows.length) throw new MusicConflictError("Otra persona cambió o eliminó este álbum mientras lo editabas. Recargá la lista.");
    return toAlbum(rows[0]);
  } catch (error) {
    if (duplicate(error)) throw new MusicValidationError(`Ya hay un álbum «${input.title}» de ${input.artistName}.`);
    throw error;
  }
}

/** Deletes an album without songs. One with songs is refused by the base (on delete restrict), and the person reads why. */
export async function deleteAlbum(siteId: string, id: string): Promise<void> {
  try {
    await albums(siteId)(`id=eq.${id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  } catch (error) {
    if (stillUsed(error)) throw new MusicValidationError("El álbum tiene canciones: pasalas a otro álbum o eliminalas antes.");
    throw error;
  }
}

/** A new category at the end of the order. */
export async function createCategory(siteId: string, id: string, input: CategoryInput): Promise<Category> {
  const rows = await categories(siteId)(`${categoryColumns}&limit=1000`);
  if (rows.some(row => nameKey(row.name) === nameKey(input.name))) throw new MusicValidationError(`Ya existe la categoría «${input.name}».`);
  const slug = uniqueSlug(slugify(input.name, "categoria"), new Set(rows.map(row => row.slug)));
  const position = Math.max(0, ...rows.map(row => row.position)) + 1;
  try {
    const [row] = await categories(siteId)(categoryColumns, { method: "POST", body: JSON.stringify({ id, name: input.name, slug, position }) });
    return toCategory(row);
  } catch (error) {
    if (duplicate(error)) throw new MusicValidationError(`Ya existe la categoría «${input.name}».`);
    throw error;
  }
}

/** Renames a category over `revision` only; its address stays. */
export async function updateCategory(siteId: string, id: string, revision: number, input: CategoryInput): Promise<Category> {
  const body = JSON.stringify({ name: input.name, revision: revision + 1, updated_at: new Date().toISOString() });
  try {
    const rows = await categories(siteId)(`id=eq.${id}&revision=eq.${revision}&${categoryColumns}`, { method: "PATCH", body });
    if (!rows.length) throw new MusicConflictError("Otra persona cambió o eliminó esta categoría mientras la editabas. Recargá la lista.");
    return toCategory(rows[0]);
  } catch (error) {
    if (duplicate(error)) throw new MusicValidationError(`Ya existe la categoría «${input.name}».`);
    throw error;
  }
}

/** Deletes a category; its songs stay, only without it. */
export async function deleteCategory(siteId: string, id: string): Promise<void> {
  await categories(siteId)(`id=eq.${id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

/** The order of the categories, as the list of their ids: each one takes its place in the list. Ids of other sites are left out by the scope. */
export async function orderCategories(siteId: string, ids: string[]): Promise<Category[]> {
  await Promise.all(ids.map((id, n) => categories(siteId)(`id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ position: n + 1 }) })));
  return (await categories(siteId)(`${categoryColumns}&order=position.asc,name.asc`)).map(toCategory);
}
