"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDownloads } from "./use-downloads";
import { useSiteAccount, type SiteAccountState } from "@/platform/accounts/ui/site-account";
import {
  nextOnEnd, nextOnSkip, nextRepeat, playThreshold, previousOnSkip, shuffled, type PublicCatalog, type PublicTrack, type Repeat,
} from "../../domain/player";

// The player of a music site (docs/ROADMAP.md, M1, step 3), mounted once in the layout so it keeps playing between pages. One <audio> for the
// whole queue: a song changes by swapping its source, never by creating another element (iPhone stops a new one that did not come from a tap).
// No Web Audio, which the system suspends in the background. The lock screen and headphones drive it through the Media Session API.

export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "error";
/** `demo`: the seconds this person may hear without an account (null: the whole song). */
type Grant = { url: string; lyrics: string; demo: number | null };
type Saved = { order: string[]; queue: string[]; index: number; time: number; shuffle: boolean; repeat: Repeat; context: string };

export type Player = {
  siteId: string;
  /** The address of a song's own page (under the preview's path in /vista-previa). */
  songHref: (track: PublicTrack) => string;
  /** The site's home page (the preview's, inside /vista-previa). */
  homeHref: string;
  /** The next songs of the queue, for the panel beside the page. */
  upNext: readonly PublicTrack[];
  /** 0 to 1. Phones ignore it (their buttons rule); it matters on a computer. */
  volume: number;
  setVolume: (volume: number) => void;
  catalog: PublicCatalog;
  downloads: Readonly<Record<string, { size: number }>>;
  downloadBusy: readonly string[];
  offlineEnabled: boolean;
  download: (tracks: readonly PublicTrack[]) => void;
  removeDownload: (id: string) => void;
  byId: ReadonlyMap<string, PublicTrack>;
  current?: PublicTrack;
  status: PlayerStatus;
  shuffle: boolean;
  repeat: Repeat;
  /** Where the queue came from, for «Reproduciendo desde…». */
  context: string;
  /** The current song's lyrics; undefined until its address arrives. */
  lyrics?: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Plays `ids` as the queue, from `startId` (else the first, or a random one with shuffle). */
  playList: (ids: readonly string[], startId: string | undefined, context: string, options?: { shuffle?: boolean }) => void;
  toggle: () => void;
  /** Plays a song already in the queue, keeping the queue. */
  jump: (id: string) => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  /** The audio's position right now, read straight from the element: for drawing every frame (the karaoke) without re-rendering. */
  audioTime: () => number;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  account: SiteAccountState;
  /** The signed-in person's favourites, the latest first; null without an account or until they load. */
  favorites: readonly string[] | null;
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => void;
  /** Songs started on this device, the latest first. */
  recent: readonly string[];
  notice: string;
  /** Shows a short message over the player for a few seconds. */
  say: (message: string) => void;
  /** The seconds of the current song this person may hear (a demo, without an account), or null. */
  demo: number | null;
  /** The demo ended: the invitation to sign up is open. */
  demoEnded: boolean;
  closeDemo: () => void;
};

/** The volume is the device's, the same on every music site. */
const volumeKey = "music-volume";

const PlayerContext = createContext<Player | null>(null);
/** The playing position lives apart: it changes four times a second, and only the progress bars and the lyrics need it. */
const ClockContext = createContext({ time: 0, duration: 0 });

export function usePlayer() {
  const player = useContext(PlayerContext);
  if (!player) throw new Error("usePlayer: falta <MusicPlayer> alrededor.");
  return player;
}
export const useClock = () => useContext(ClockContext);

/** Where the sign-in sends the person back to: this very page. */
export const signInHref = (account: SiteAccountState) =>
  account.loading ? "/" : `${account.signIn}?${new URLSearchParams({ volver: window.location.href })}`;

const read = <T,>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; } catch { return null; }
};
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or full: not kept */ } };

export function MusicPlayer({ siteId, catalog, home = "/", offlineEnabled, children }: { siteId: string; catalog: PublicCatalog; home?: string; offlineEnabled: boolean; children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const offlineUrl = useRef<string | null>(null);
  useEffect(() => () => {
    if (offlineUrl.current) URL.revokeObjectURL(offlineUrl.current);
  }, []);
  const byId = useMemo(() => new Map(catalog.tracks.map(track => [track.id, track])), [catalog]);
  const [order, setOrder] = useState<string[]>([]);
  const [queue, setQueue] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<PlayerStatus>("idle");
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [context, setContext] = useState("");
  const [clock, setClock] = useState({ time: 0, duration: 0 });
  const [lyrics, setLyrics] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [demo, setDemo] = useState<number | null>(null);
  const [demoEnded, setDemoEnded] = useState(false);
  const demoRef = useRef<number | null>(null);
  const closeDemo = useCallback(() => setDemoEnded(false), []);
  const audioTime = useCallback(() => {
    const audio = audioRef.current;
    return audio?.getAttribute("src") ? audio.currentTime : resumeAt.current;
  }, []);
  const [recent, setRecent] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[] | null>(null);
  const [volume, setVolumeState] = useState(1);
  const account = useSiteAccount();

  const current = byId.get(queue[index] ?? "");
  const storageKey = `music-player:${siteId}`;
  const recentKey = `music-recent:${siteId}`;

  // What the audio's events and the lock screen read: always the latest, without re-creating their handlers.
  const live = useRef({ queue, index, repeat, status, current });
  useEffect(() => { live.current = { queue, index, repeat, status, current }; });
  const loadToken = useRef(0);
  const resumeAt = useRef(0);
  const retried = useRef("");
  /** The next song's address, asked for near the end of the current one: with the screen off there may be no time to ask after it ends. */
  const prefetched = useRef(new Map<string, Promise<Grant>>());
  const heard = useRef({ id: "", seconds: 0, last: 0, counted: false, prefetched: false });

  const say = useCallback((message: string) => setNotice(message), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const fetchGrant = useCallback(async (id: string, offline = false): Promise<Grant> => {
    const response = await fetch(`/api/sites/${siteId}/music/stream?track=${id}${offline ? "&offline=1" : ""}`, { cache: "no-store", credentials: "same-origin" });
    const body = await response.json().catch(() => ({})) as Partial<Grant> & { error?: string };
    if (!response.ok || !body.url) throw new Error(body.error || "No se pudo cargar la canción. Revisá tu conexión.");
    return { url: body.url, lyrics: body.lyrics ?? "", demo: typeof body.demo === "number" && body.demo > 0 ? body.demo : null };
  }, [siteId]);

  const downloadGrant = useCallback((id: string) => fetchGrant(id, true), [fetchGrant]);
  const { downloads, busy, save, remove, load: loadDownload } = useDownloads(siteId, offlineEnabled, catalog.tracks, downloadGrant, say);
  const download = (tracks: readonly PublicTrack[]) => {
    if (account.loading) return;
    if (!account.account) {
      if (navigator.onLine && !document.querySelector('meta[name="music-offline-shell"]')) window.location.href = signInHref(account);
      else say("Conectate para descargar canciones.");
      return;
    }
    void save(tracks);
  };

  /**
   * A tap is the browser's permission to play. The address arrives after a request, too late for iPhone's taste, so a tap first plays the empty
   * element: from then on the same element may play whatever it gets.
   */
  const unlock = () => {
    const audio = audioRef.current;
    if (audio && !audio.getAttribute("src")) void audio.play().catch(() => undefined);
  };

  /** Starts song `at` of `nextQueue` (or only selects it, paused, without asking for it). */
  const load = useCallback(async (nextQueue: string[], at: number, { autoplay = true, from = 0 } = {}) => {
    const audio = audioRef.current;
    const id = nextQueue[at];
    if (!audio || !id) return;
    const token = ++loadToken.current;
    setQueue(nextQueue);
    setIndex(at);
    setClock({ time: from, duration: byId.get(id)?.durationSeconds ?? 0 });
    heard.current = { id, seconds: 0, last: from, counted: false, prefetched: false };
    resumeAt.current = from;
    if (!autoplay) { setStatus("paused"); return; }
    setStatus("loading");
    setRecent(list => [id, ...list.filter(item => item !== id)].slice(0, 20));
    try {
      const pending = prefetched.current.get(id);
      prefetched.current.delete(id);
      const local = await loadDownload(id).catch(() => null);
      const url = local ? URL.createObjectURL(local.audio) : null;
      const grant = local && url
        ? { url, lyrics: local.lyrics, demo: null }
        : await (pending?.catch(() => fetchGrant(id)) ?? fetchGrant(id));
      if (token !== loadToken.current) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (offlineUrl.current) URL.revokeObjectURL(offlineUrl.current);
      offlineUrl.current = url;
      setLyrics(all => ({ ...all, [id]: grant.lyrics }));
      demoRef.current = grant.demo;
      setDemo(grant.demo);
      if (grant.demo !== null && resumeAt.current >= grant.demo) resumeAt.current = 0;
      audio.src = grant.url;
      await audio.play();
    } catch (error) {
      if (token !== loadToken.current) return;
      const name = (error as Error).name;
      if (name === "AbortError") return;
      // The browser wants a tap first (an autoplay rule): the song stays ready, paused.
      if (name === "NotAllowedError") { setStatus("paused"); return; }
      setStatus("error");
      say((error as Error).message || "No se pudo reproducir la canción.");
    }
  }, [byId, fetchGrant, loadDownload, say]);

  const playList: Player["playList"] = (ids, startId, from, options) => {
    const list = ids.filter(id => byId.has(id));
    if (!list.length) return;
    if (startId && startId === current?.id && status !== "error") { toggle(); return; }
    unlock();
    const mix = options?.shuffle ?? shuffle;
    const start = startId ?? (mix ? list[Math.floor(Math.random() * list.length)] : list[0]);
    const nextQueue = mix ? shuffled(list, start) : list;
    prefetched.current.clear();
    setOrder(list);
    setShuffle(mix);
    setContext(from);
    void load(nextQueue, Math.max(0, nextQueue.indexOf(start)));
  };

  function toggle() {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (status === "playing" || status === "loading") {
      // Still asking for the address: forget the answer, so it does not start after the pause.
      if (!audio.getAttribute("src") || audio.paused) { loadToken.current += 1; setStatus("paused"); }
      audio.pause();
      return;
    }
    if (!audio.getAttribute("src") || status === "error" || heard.current.id !== current.id) {
      unlock();
      void load(queue, index, { from: status === "error" ? 0 : clock.time });
      return;
    }
    void audio.play().catch(() => setStatus("paused"));
  }

  const next = () => { unlock(); void load(queue, nextOnSkip(queue.length, index)); };
  const jump = (id: string) => { const at = queue.indexOf(id); if (at >= 0) { unlock(); void load(queue, at); } };

  const previous = () => {
    const audio = audioRef.current;
    const seconds = audio?.getAttribute("src") ? audio.currentTime : clock.time;
    const step = previousOnSkip(queue.length, index, seconds);
    if (step.restart) { seek(0); return; }
    unlock();
    void load(queue, step.index);
  };

  function seek(seconds: number) {
    const audio = audioRef.current;
    // A demo cannot be skipped past its end.
    const end = demoRef.current === null ? clock.duration || seconds : demoRef.current - 0.5;
    const time = Math.max(0, Math.min(seconds, end));
    if (audio?.getAttribute("src") && heard.current.id === current?.id) audio.currentTime = time;
    else resumeAt.current = time;
    heard.current.last = time;
    setClock(value => ({ ...value, time }));
  }

  const toggleShuffle = () => {
    const id = queue[index];
    if (!id) { setShuffle(value => !value); return; }
    prefetched.current.clear();
    if (shuffle) { setQueue(order); setIndex(Math.max(0, order.indexOf(id))); }
    else { const mixed = shuffled(order, id); setQueue(mixed); setIndex(0); }
    setShuffle(!shuffle);
  };

  const cycleRepeat = () => setRepeat(value => nextRepeat(value));

  // The audio's events.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onPlaying = () => setStatus("playing");
    const onPause = () => setStatus(value => (value === "error" ? value : "paused"));
    const onWaiting = () => setStatus("loading");
    const onMetadata = () => {
      if (resumeAt.current > 0 && resumeAt.current < audio.duration) audio.currentTime = resumeAt.current;
      resumeAt.current = 0;
    };
    const onTime = () => {
      const { current: track, queue: list, index: at, repeat: mode } = live.current;
      const time = audio.currentTime;
      const full = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track?.durationSeconds ?? 0;
      // A demo ends at its limit: back to the start, paused, and the invitation to sign up. The bars measure the demo, not the song.
      const limit = demoRef.current;
      if (limit !== null && time >= limit) {
        audio.pause();
        audio.currentTime = 0;
        setClock({ time: 0, duration: limit });
        setDemoEnded(true);
        return;
      }
      const duration = limit === null ? full : Math.min(limit, full);
      setClock({ time, duration });
      const mark = heard.current;
      if (!track || mark.id !== track.id) return;
      const step = time - mark.last;
      if (step > 0 && step < 1.5 && !audio.paused) mark.seconds += step;
      mark.last = time;
      if (!mark.counted && mark.seconds >= playThreshold(full)) {
        mark.counted = true;
        void fetch(`/api/sites/${siteId}/music/plays`, {
          method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackId: track.id }),
        }).catch(() => undefined);
      }
      if (!offlineUrl.current && !mark.prefetched && limit === null && duration - time < 20) {
        mark.prefetched = true;
        const after = nextOnEnd(list.length, at, mode);
        if (after !== null && list[after]) {
          const pending = fetchGrant(list[after]);
          pending.catch(() => undefined);
          prefetched.current.set(list[after], pending);
        }
      }
      if ("mediaSession" in navigator && Math.floor(time) % 5 === 0 && duration) {
        try { navigator.mediaSession.setPositionState({ duration, position: Math.min(time, duration), playbackRate: audio.playbackRate }); } catch { /* unsupported */ }
      }
    };
    const onEnded = () => {
      const { queue: list, index: at, repeat: mode } = live.current;
      const after = nextOnEnd(list.length, at, mode);
      if (after === null) { setStatus("paused"); audio.currentTime = 0; setClock(value => ({ ...value, time: 0 })); return; }
      void load(list, after);
    };
    const onError = () => {
      const { current: track, queue: list, index: at } = live.current;
      if (!audio.getAttribute("src") || !track) return;
      // An address that expired (a long pause): ask for a new one once, from where it was.
      if (retried.current !== track.id) {
        retried.current = track.id;
        void load(list, at, { from: audio.currentTime });
        return;
      }
      setStatus("error");
      say(`No se pudo reproducir «${track.title}».`);
    };
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("loadedmetadata", onMetadata);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("loadedmetadata", onMetadata);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [fetchGrant, load, say, siteId]);

  // The lock screen, the notification and the headphones.
  const actions = useRef({ toggle, next, previous, seek });
  useEffect(() => { actions.current = { toggle, next, previous, seek }; });
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => actions.current.toggle()],
      ["pause", () => actions.current.toggle()],
      ["nexttrack", () => actions.current.next()],
      ["previoustrack", () => actions.current.previous()],
      ["seekto", details => { if (details.seekTime !== undefined) actions.current.seek(details.seekTime); }],
    ];
    for (const [action, handler] of handlers) { try { session.setActionHandler(action, handler); } catch { /* not supported here */ } }
    return () => { for (const [action] of handlers) { try { session.setActionHandler(action, null); } catch { /* idem */ } } };
  }, []);
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title, artist: current.artist, album: current.album,
      artwork: current.cover ? [{ src: new URL(current.cover, window.location.href).href, sizes: "512x512", type: "image/webp" }] : [],
    });
  }, [current]);
  useEffect(() => {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = status === "playing" ? "playing" : status === "idle" ? "none" : "paused";
  }, [status]);

  // The last queue and the recent songs come back on the next visit, paused where they were.
  useEffect(() => {
    const saved = read<Saved>(storageKey);
    const known = (ids: unknown) => (Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string" && byId.has(id)) : []);
    const savedRecent = known(read<string[]>(recentKey));
    // Read after mount: the server's HTML knows nothing of this device.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedRecent.length) setRecent(savedRecent);
    const savedVolume = Number(read<number>(volumeKey));
    if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1 && read<number>(volumeKey) !== null) setVolumeState(savedVolume);
    if (!saved) return;
    const savedQueue = known(saved.queue);
    const id = saved.queue?.[saved.index];
    if (!id || !savedQueue.includes(id)) return;
    setOrder(known(saved.order));
    setQueue(savedQueue);
    setIndex(savedQueue.indexOf(id));
    setShuffle(saved.shuffle === true);
    setRepeat(saved.repeat === "all" || saved.repeat === "one" ? saved.repeat : "off");
    setContext(typeof saved.context === "string" ? saved.context.slice(0, 80) : "");
    setStatus("paused");
    const time = Number(saved.time) || 0;
    resumeAt.current = time;
    setClock({ time, duration: byId.get(id)?.durationSeconds ?? 0 });
  }, [byId, recentKey, storageKey]);
  useEffect(() => {
    if (!queue.length) return;
    const save = () => write(storageKey, { order, queue, index, shuffle, repeat, context, time: audioRef.current?.getAttribute("src") ? audioRef.current.currentTime : resumeAt.current } satisfies Saved);
    save();
    const timer = setInterval(save, 5000);
    window.addEventListener("pagehide", save);
    return () => { clearInterval(timer); window.removeEventListener("pagehide", save); };
  }, [context, index, order, queue, repeat, shuffle, storageKey]);
  useEffect(() => { if (recent.length) write(recentKey, recent); }, [recent, recentKey]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume; }, [volume]);
  const setVolume = (value: number) => { const next = Math.max(0, Math.min(1, value)); setVolumeState(next); write(volumeKey, next); };
  const base = home.replace(/\/$/, "");

  // Favourites, once the account is known.
  useEffect(() => {
    if (account.loading || !account.account) return;
    let alive = true;
    fetch(`/api/sites/${siteId}/music/favorites`, { cache: "no-store", credentials: "same-origin" })
      .then(response => (response.ok ? response.json() as Promise<{ trackIds: string[] }> : Promise.reject(new Error(String(response.status)))))
      .then(body => { if (alive) setFavorites(body.trackIds.filter(id => byId.has(id))); })
      .catch(() => { if (alive) setFavorites([]); });
    return () => { alive = false; };
  }, [account, byId, siteId]);

  const favoriteSet = useMemo(() => new Set(favorites ?? []), [favorites]);
  const toggleFavorite = (id: string) => {
    if (account.loading) return;
    if (!account.account) { window.location.href = signInHref(account); return; }
    const was = favoriteSet.has(id);
    const apply = (keep: boolean) => setFavorites(list => (keep ? [id, ...(list ?? []).filter(item => item !== id)] : (list ?? []).filter(item => item !== id)));
    apply(!was);
    fetch(`/api/sites/${siteId}/music/favorites`, {
      method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trackId: id, favorite: !was }),
    })
      .then(response => { if (!response.ok) throw new Error(String(response.status)); })
      .catch(() => { apply(was); say("No se pudo guardar tu favorita. Probá de nuevo."); });
  };

  const player: Player = {
    siteId, songHref: track => `${base}/cancion/${track.slug}`, homeHref: base || "/",
    upNext: queue.slice(index + 1, index + 6).map(id => byId.get(id)).filter((track): track is PublicTrack => Boolean(track)), volume, setVolume, catalog, byId, current, status, shuffle, repeat, context, lyrics: current ? lyrics[current.id] : undefined, open, setOpen,
    playList, toggle, jump, audioTime, next, previous, seek, toggleShuffle, cycleRepeat,
    downloads, downloadBusy: busy, offlineEnabled, download, removeDownload: id => void remove(id),
    account, favorites, isFavorite: id => favoriteSet.has(id), toggleFavorite, recent, notice, say,
    demo, demoEnded, closeDemo,
  };

  return <PlayerContext.Provider value={player}>
    <ClockContext.Provider value={clock}>
      {children}
      {/* Never shown: the controls are the site's own (download protection, option 1). */}
      <audio ref={audioRef} preload="none" controlsList="nodownload noplaybackrate" onContextMenu={event => event.preventDefault()} className="hidden" />
    </ClockContext.Provider>
  </PlayerContext.Provider>;
}
