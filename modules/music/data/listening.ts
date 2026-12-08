import "server-only";
import { createHmac } from "node:crypto";
import { unstable_cache } from "next/cache";
import { rpc, siteTable } from "@/platform/db";
import { publicRevalidate, publicTags } from "@/platform/sites/server";
import { signedDownloadUrl } from "@/platform/storage/server";
import { demoLimit, type PublicCatalog, type PublicTrack } from "../domain/player";
import { readCatalog } from "./catalog";
import { markDemo } from "./metrics";

// Server-only access to what the public site of a music site reads and writes (supabase/schema.sql, «Escuchas y favoritas de Hāzsheiel»):
// the published catalogue, each song's signed address, the plays and the favourites.

const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = () => process.env.ANKORA_SESSION_SECRET || "";

/** Who listens, as the base sees it: a keyed hash of the account, or of the address without one. Enough to count, useless to find the person. */
export const listenerOf = (accountId: string | null, address: string) =>
  createHmac("sha256", secret()).update(accountId ? `music-account:${accountId}` : `music-ip:${address}`).digest("hex").slice(0, 32);

/** How far back «Más escuchadas» looks, and how many it shows. */
const topDays = 30;
const topSize = 10;

async function readPublicCatalog(siteId: string): Promise<PublicCatalog> {
  const [catalog, top] = await Promise.all([
    readCatalog(siteId),
    // Before the plays exist (schema.sql not run again) the site still shows its songs, without the most played.
    rpc<{ track_id: string; plays: number }[]>("music_top_tracks", { p_site: siteId, p_days: topDays, p_limit: topSize }).catch(() => []),
  ]);
  const albums = new Map(catalog.albums.map(album => [album.id, album]));
  const artists = new Map(catalog.artists.map(artist => [artist.id, artist.name]));
  const tracks: PublicTrack[] = catalog.tracks
    .filter(track => track.published && track.audioPath && track.durationSeconds)
    .map(track => {
      const album = albums.get(track.albumId);
      return {
        id: track.id, slug: track.slug, title: track.title, artist: (album && artists.get(album.artistId)) ?? "", album: album?.title ?? "", albumId: track.albumId,
        trackNumber: track.trackNumber, cover: track.cover || album?.cover || "", durationSeconds: track.durationSeconds!, categoryIds: track.categoryIds,
      };
    });
  const published = new Set(tracks.map(track => track.id));
  const used = new Set(tracks.flatMap(track => track.categoryIds));
  return {
    categories: catalog.categories.filter(category => used.has(category.id)).map(({ id, name, slug }) => ({ id, name, slug })),
    tracks,
    topIds: (Array.isArray(top) ? top : []).map(row => row.track_id).filter(id => published.has(id)),
  };
}

/**
 * The published songs, their categories (only those with songs) and the most played, for the public pages. Cached an hour, and refreshed when the
 * panel saves (publicTags.music); the most played may lag that hour, which is fine for a ranking.
 */
export const publicCatalog = unstable_cache(readPublicCatalog, ["public-music-catalog", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.music] });

/**
 * One published song and its lyrics, for its own page. The lyrics are public text (only the audio is guarded), so the page shows them without
 * asking for the song. Cached and refreshed like the catalogue.
 */
export const publicSong = unstable_cache(async (siteId: string, slug: string) => {
  const catalog = await readCatalog(siteId);
  const track = catalog.tracks.find(item => item.slug === slug && item.published && item.audioPath && item.durationSeconds);
  return track ? { id: track.id, lyrics: track.lyrics } : null;
}, ["public-music-song", supabaseKey], { revalidate: publicRevalidate, tags: [publicTags.music] });

/** `demo`: the seconds the player may play (no account), or null for the whole song. */
export type StreamGrant = { status: "ok"; url: string; lyrics: string; demo: number | null } | { status: "missing" | "limit" };

/**
 * A signed address for one published song, noted for the listener; or why not. With an account it lasts the song plus ten minutes. Without one
 * the song is a demo (demoSeconds) and the address lasts two minutes: enough to start and play the demo, little to copy it.
 */
export async function grantStream(siteId: string, trackId: string, listener: string, perHour: number, signedIn: boolean): Promise<StreamGrant> {
  const grant = await rpc<{ status: string; audio_path?: string; duration?: number; lyrics?: string }>("music_stream_grant", {
    p_site: siteId, p_track: trackId, p_listener: listener, p_limit: perHour,
  });
  if (grant.status === "limit") return { status: "limit" };
  if (grant.status !== "ok" || !grant.audio_path || !grant.duration) return { status: "missing" };
  const demo = signedIn ? null : demoLimit(grant.duration);
  // A demo is noted for the panel's metrics on the way, alongside the signing; noting it never fails the song.
  const [url] = await Promise.all([
    signedDownloadUrl("audio", siteId, grant.audio_path, demo === null ? grant.duration + 600 : 120),
    demo === null ? null : markDemo(siteId, trackId, listener, "demo"),
  ]);
  return { status: "ok", url, lyrics: grant.lyrics ?? "", demo };
}

/** Counts a play when the server's rule allows it (see music_record_play); answers whether it counted. */
export async function recordPlay(siteId: string, trackId: string, listener: string, accountId: string | null) {
  return await rpc<boolean>("music_record_play", { p_site: siteId, p_track: trackId, p_listener: listener, p_account: accountId }) === true;
}

const favorites = (siteId: string) => siteTable<{ track_id: string }>("music_favorites", siteId, "Falta la tabla music_favorites en Supabase. Corré supabase/schema.sql en el SQL Editor.");

/** An account's favourite songs on the site, the latest first. */
export async function favoritesOf(siteId: string, accountId: string) {
  return (await favorites(siteId)(`account_id=eq.${accountId}&select=track_id&order=created_at.desc&limit=2000`)).map(row => row.track_id);
}

/** Adds or removes one favourite. Adding twice keeps one. */
export async function setFavorite(siteId: string, accountId: string, trackId: string, favorite: boolean) {
  if (favorite) {
    await favorites(siteId)("on_conflict=site_id,account_id,track_id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ account_id: accountId, track_id: trackId }),
    });
  } else {
    await favorites(siteId)(`account_id=eq.${accountId}&track_id=eq.${trackId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }
}
