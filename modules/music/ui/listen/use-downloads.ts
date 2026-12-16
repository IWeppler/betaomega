"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicTrack } from "../../domain/player";

type Download = { size: number; lyrics: string };
type Grant = { url: string; lyrics: string };

function trackKey(id: string) {
  return new URL(`/api/music-downloads/${encodeURIComponent(id)}`, location.origin).href;
}

function openDownloads(siteId: string) {
  return caches.open(`music-downloads:${siteId}`);
}

async function prepareHome() {
  const registration = await navigator.serviceWorker.register("/music-sw.js");
  const worker = registration.installing ?? registration.waiting;
  if (worker) await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (worker.state !== "activated" && worker.state !== "redundant") return;
      worker.removeEventListener("statechange", check);
      if (worker.state === "activated" || registration.active) resolve();
      else reject(new Error("No se pudo preparar la app sin conexión."));
    };
    worker.addEventListener("statechange", check);
    check();
  });
  const active = registration.active;
  if (!active) throw new Error("No se pudo preparar la app sin conexión.");
  const channel = new MessageChannel();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("No se pudo guardar la portada.")), 15000);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data === true) resolve();
        else reject(new Error("No se pudo guardar la portada."));
      };
      active.postMessage("save-music-home", [channel.port2]);
    });
  } finally {
    channel.port1.close();
  }
}

export function useDownloads(siteId: string, enabled: boolean, tracks: readonly PublicTrack[], grant: (id: string) => Promise<Grant>, say: (message: string) => void) {
  const [downloads, setDownloads] = useState<Record<string, Download>>({});
  const [busy, setBusy] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  const revision = useRef(0);
  const refresh = useCallback(async (reconnected: boolean) => {
    const cache = await openDownloads(siteId);
    const keys = await cache.keys();
    if (keys.length && navigator.onLine && (reconnected || !document.querySelector('meta[name="music-offline-shell"]'))) {
      const available = await fetch(`/api/sites/${siteId}/music/stream?offline=library`, { cache: "no-store", signal: AbortSignal.timeout(5000) })
        .then(async response => response.ok ? await response.json() as { trackIds: string[] } : null)
        .catch(() => null);
      if (available) {
        const published = new Set(available.trackIds.map(trackKey));
        await Promise.all(keys.filter(key => !published.has(key.url)).map(key => cache.delete(key)));
      }
    }
    const entries = await Promise.all(tracks.map(async track => {
      const response = await cache.match(trackKey(track.id));
      if (!response) return null;
      const metadata = response.headers.get("X-Music-Download");
      return metadata ? [track.id, JSON.parse(decodeURIComponent(metadata)) as Download] as const : null;
    }));
    return Object.fromEntries(entries.filter(entry => entry !== null));
  }, [siteId, tracks]);

  useEffect(() => {
    if (!enabled || !("caches" in window) || !("serviceWorker" in navigator)) return;
    let active = true;
    const sync = (reconnected: boolean) => {
      const before = revision.current;
      void refresh(reconnected).then(entries => {
        if (active && revision.current === before) setDownloads(entries);
      }).catch(() => undefined);
    };
    const online = () => sync(true);
    sync(false);
    window.addEventListener("online", online);
    return () => {
      active = false;
      window.removeEventListener("online", online);
    };
  }, [enabled, refresh]);

  async function save(items: readonly PublicTrack[]) {
    if (!enabled || !("caches" in window) || !("serviceWorker" in navigator)) {
      say("Este navegador no permite guardar música sin conexión.");
      return;
    }
    const selected = items.filter(track => !downloads[track.id] && !pending.current.has(track.id));
    if (!selected.length) return;
    for (const track of selected) pending.current.add(track.id);
    setBusy([...pending.current]);
    let saved = 0;
    try {
      void navigator.storage?.persist?.().catch(() => undefined);
      await prepareHome();
      const cache = await openDownloads(siteId);
      for (const track of selected) {
        try {
          const permission = await grant(track.id);
          const response = await fetch(permission.url, { cache: "no-store", credentials: "omit" });
          if (response.status !== 200) throw new Error("Audio incompleto");
          const audio = await response.blob();
          if (!audio.size) throw new Error("Audio vacío");
          const info: Download = { size: audio.size, lyrics: permission.lyrics };
          await cache.put(trackKey(track.id), new Response(audio, { headers: {
            "Content-Type": audio.type || "audio/mpeg",
            "X-Music-Download": encodeURIComponent(JSON.stringify(info)),
          } }));
          revision.current++;
          setDownloads(current => ({ ...current, [track.id]: info }));
          saved++;
          if (track.cover) {
            const cover = new URL(track.cover, location.origin);
            const request = new Request(cover, { mode: "no-cors", signal: AbortSignal.timeout(5000) });
            await fetch(request).then(async response => {
              if (response.ok || response.type === "opaque") await (await caches.open("music-covers")).put(request, response);
            }).catch(() => undefined);
          }
        } catch {
          // Keep completed songs if another one fails.
        } finally {
          pending.current.delete(track.id);
          setBusy([...pending.current]);
        }
      }
    } catch {
      // Setup failed before storing any audio.
    } finally {
      for (const track of selected) pending.current.delete(track.id);
      setBusy([...pending.current]);
    }
    say(saved === selected.length ? "Descarga lista para escuchar sin conexión."
      : saved ? `Se guardaron ${saved} de ${selected.length} canciones.`
        : "No se pudo descargar. Revisá la conexión y el espacio disponible.");
  }

  async function remove(id: string) {
    if (pending.current.has(id)) return;
    try {
      const cache = await openDownloads(siteId);
      await cache.delete(trackKey(id));
      revision.current++;
      setDownloads(current => Object.fromEntries(Object.entries(current).filter(([trackId]) => trackId !== id)));
    } catch {
      say("No se pudo borrar la descarga.");
    }
  }

  const load = useCallback(async (id: string) => {
    if (!enabled || !("caches" in window)) return null;
    const response = await (await openDownloads(siteId)).match(trackKey(id));
    const metadata = response?.headers.get("X-Music-Download");
    if (!response || !metadata) return null;
    const { lyrics } = JSON.parse(decodeURIComponent(metadata)) as Download;
    return { audio: await response.blob(), lyrics };
  }, [enabled, siteId]);

  return { downloads, busy, save, remove, load };
}
