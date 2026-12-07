// Client-safe public entry: types and pure rules only. Server code goes through server.ts.
export {
  audioFormatOf, canonicalName, distinctNames, filterTracks, formatDuration, maxAudioBytes, musicLimits, nameKey, sortCategories, sortTracks,
  tracksPerCategory,
} from "./domain/catalog";
export type { Album, AlbumInput, Artist, Catalog, Category, CategoryInput, Track, TrackInput } from "./domain/catalog";
export type { PublicCatalog, PublicCategory, PublicTrack } from "./domain/player";
