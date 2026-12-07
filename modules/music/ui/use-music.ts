"use client";

import { useCallback, useEffect, useState } from "react";
import { audioFormatOf, maxAudioBytes, musicLimits, type Album, type AlbumInput, type Catalog, type Category, type CategoryInput, type Track, type TrackInput } from "../domain/catalog";

/** Every route of this module answers `{ error }` with a message for the person, so that message is what gets thrown. */
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return data;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** The site's catalogue, loaded once the screen is on, and the writes, each of one item. Every write updates the copy on screen. */
export function useMusic(siteId: string) {
  const base = `/api/sites/${siteId}/music`;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setCatalog((await request<{ catalog: Catalog }>(base)).catalog);
      setError("");
    } catch (failure) { setError((failure as Error).message); }
  }, [base]);
  // After the effect, not in it: the first read starts once the screen is on.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  // A song may have created an artist, an album or categories: after its save the whole catalogue is read again, quietly.
  const refresh = () => void load();
  const putTrack = (track: Track) => setCatalog(c => c && { ...c, tracks: [...c.tracks.filter(t => t.id !== track.id), track] });

  return {
    catalog, error, load,
    createTrack: async (id: string, input: TrackInput) => { const { track } = await request<{ track: Track }>(`${base}/tracks`, json("POST", { ...input, id })); putTrack(track); refresh(); return track; },
    updateTrack: async (id: string, revision: number, input: TrackInput) => { const { track } = await request<{ track: Track }>(`${base}/tracks`, json("PATCH", { ...input, id, revision })); putTrack(track); refresh(); return track; },
    removeTrack: async (id: string) => { await request(`${base}/tracks`, json("DELETE", { id })); setCatalog(c => c && { ...c, tracks: c.tracks.filter(t => t.id !== id) }); },
    createAlbum: async (id: string, input: AlbumInput) => { const { album } = await request<{ album: Album }>(`${base}/albums`, json("POST", { ...input, id })); refresh(); return album; },
    updateAlbum: async (id: string, revision: number, input: AlbumInput) => { const { album } = await request<{ album: Album }>(`${base}/albums`, json("PATCH", { ...input, id, revision })); refresh(); return album; },
    removeAlbum: async (id: string) => { await request(`${base}/albums`, json("DELETE", { id })); setCatalog(c => c && { ...c, albums: c.albums.filter(a => a.id !== id) }); },
    createCategory: async (id: string, input: CategoryInput) => { const { category } = await request<{ category: Category }>(`${base}/categories`, json("POST", { ...input, id })); setCatalog(c => c && { ...c, categories: [...c.categories, category] }); return category; },
    updateCategory: async (id: string, revision: number, input: CategoryInput) => { const { category } = await request<{ category: Category }>(`${base}/categories`, json("PATCH", { ...input, id, revision })); setCatalog(c => c && { ...c, categories: c.categories.map(x => x.id === id ? category : x) }); return category; },
    removeCategory: async (id: string) => { await request(`${base}/categories`, json("DELETE", { id })); setCatalog(c => c && { ...c, categories: c.categories.filter(x => x.id !== id), tracks: c.tracks.map(t => ({ ...t, categoryIds: t.categoryIds.filter(x => x !== id) })) }); },
    orderCategories: async (ids: string[]) => { const { categories } = await request<{ categories: Category[] }>(`${base}/categories/order`, json("PUT", { ids })); setCatalog(c => c && { ...c, categories }); },
  };
}

/** How long a song lasts, read by the browser from the chosen file. Rejects when the browser cannot play it. */
function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    const done = () => URL.revokeObjectURL(url);
    audio.onloadedmetadata = () => {
      done();
      if (Number.isFinite(audio.duration) && audio.duration > 0) resolve(audio.duration);
      else reject(new Error("No se pudo leer la duración del audio. Probá con otro archivo."));
    };
    audio.onerror = () => { done(); reject(new Error("Este navegador no puede leer ese audio. Probá con un MP3.")); };
    audio.src = url;
  });
}

/**
 * Uploads a song's audio straight to the private bucket: the server hands out a one-time signed URL, the browser sends the file there (with its
 * progress, 0 to 1) and answers the path to save with the song, and its duration in whole seconds.
 */
export async function uploadAudio(siteId: string, file: File, onProgress: (share: number) => void): Promise<{ path: string; durationSeconds: number }> {
  const format = audioFormatOf(file);
  if (!format) throw new Error("Elegí un audio MP3 o M4A.");
  if (file.size > maxAudioBytes) throw new Error("El audio puede pesar hasta 30 MB. Exportalo a 128 o 160 kbps.");
  const seconds = Math.round(await readDuration(file));
  if (seconds < 1 || seconds > musicLimits.duration) throw new Error("La canción tiene que durar entre 1 segundo y 2 horas.");
  const { path, uploadUrl, type } = await request<{ path: string; uploadUrl: string; type: string }>(`/api/sites/${siteId}/music/upload`, json("POST", { extension: format.extension, size: file.size }));
  // XMLHttpRequest, not fetch: it is the one that reports the upload's progress.
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("No se pudo subir el audio. Probá de nuevo."));
    xhr.onerror = () => reject(new Error("Se cortó la conexión mientras subía el audio. Probá de nuevo."));
    xhr.send(file);
  });
  onProgress(1);
  return { path, durationSeconds: seconds };
}
