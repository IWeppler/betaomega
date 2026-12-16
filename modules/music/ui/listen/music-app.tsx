"use client";

import { ArrowDownToLine, Heart, Play, Search, Shuffle, X } from "lucide-react";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { albumOrder, greeting, relatedTracks, searchTracks, songCount, type PublicTrack } from "../../domain/player";
import { MusicHome } from "../music-home";
import { Cover, TrackCard, TrackRow } from "./pieces";
import { usePlayer } from "./player";
import { panel } from "./song-screen";

// The home page of a music site (screen 1): greeting, search, categories, the most played, the person's favourites, songs like the last one
// heard, and every song. Everything filters in the browser: the catalogue is small and already on the page. On a computer each part is a
// bordered box of a bento grid; on a phone they run edge to edge.

const never = () => () => undefined;
type View = "all" | "favorites" | string;

export function MusicApp({ siteName }: { siteName: string }) {
  const { catalog, byId, current, recent, favorites, account, downloads, offlineEnabled } = usePlayer();
  // The hour of this device, not the server's: the page is cached for everyone. Null while the server renders it.
  const hour = useSyncExternalStore(never, () => new Date().getHours(), () => null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View | null>(null);
  const offline = useSyncExternalStore(never, () => Boolean(document.querySelector('meta[name="music-offline-shell"]')), () => false);
  const selectedView = view ?? (offline ? "downloads" : "all");

  const all = useMemo(() => albumOrder(catalog.tracks), [catalog]);
  const counts = useMemo(() => {
    const result = new Map<string, PublicTrack[]>();
    for (const track of all) for (const id of track.categoryIds) result.set(id, [...result.get(id) ?? [], track]);
    return result;
  }, [all]);
  if (!all.length) return <MusicHome siteName={siteName} />;

  const pick = (ids: readonly string[]) => ids.map(id => byId.get(id)).filter((track): track is PublicTrack => Boolean(track));
  const top = pick(catalog.topIds);
  const downloaded = all.filter(track => downloads[track.id]);
  const megabytes = downloaded.reduce((size, track) => size + downloads[track.id].size, 0) / 1024 ** 2;
  const favoriteTracks = pick(favorites ?? []);
  const seed = current ?? byId.get(recent[0] ?? "");
  const related = relatedTracks(seed, catalog.tracks, 10);
  const signedIn = !account.loading && Boolean(account.account);
  const name = !account.loading ? account.account?.name : undefined;
  const results = searchTracks(all, catalog.categories, query);
  const category = catalog.categories.find(item => item.id === selectedView);
  const choose = (next: View) => { setView(next); setQuery(""); };

  return <div className="grid w-full grid-cols-1 gap-3 lg:grid-cols-12 max-lg:mx-auto max-lg:max-w-6xl max-lg:gap-8 max-lg:px-4 max-lg:pt-6 max-lg:pb-10 sm:max-lg:px-6">
    <div className={`grid gap-4 lg:col-span-12 lg:bg-[linear-gradient(180deg,var(--color-accent-soft),var(--color-surface)_80%)] ${panel}`}>
      <h1 className="m-0 font-display text-3xl font-bold tracking-tight wrap-anywhere sm:text-4xl">
        {hour === null ? "Hola" : greeting(hour)}{name ? `, ${name}` : ""}
      </h1>
      <form role="search" onSubmit={event => event.preventDefault()} className="relative">
        <label htmlFor="music-search" className="sr-only">Buscar canciones</label>
        <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        <input id="music-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscá una canción, un álbum o una categoría"
          autoComplete="off" enterKeyHint="search"
          className="h-12 w-full appearance-none rounded-full bg-surface pr-12 pl-12 text-ink ring-1 ring-line transition-shadow placeholder:text-muted hover:ring-line-strong focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Borrar la búsqueda"
          className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink"><X size={20} aria-hidden="true" /></button>}
      </form>
      {/* The categories as tiles with a picture: they filter the page (Todas shows everything). */}
      <ul aria-label="Qué mostrar" className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))]">
        <CategoryTile name="Todas" detail={songCount(all.length)} on={selectedView === "all" && !query} onClick={() => choose("all")}
          art={<Cover src="" sizes="56px" className="size-14" />} />
        {offlineEnabled && <CategoryTile name="Descargadas" detail={songCount(downloaded.length)} on={selectedView === "downloads" && !query} onClick={() => choose("downloads")}
          art={<span className="grid size-14 shrink-0 place-items-center bg-accent text-accent-ink"><ArrowDownToLine size={22} aria-hidden="true" /></span>} />}
        {signedIn && <CategoryTile name="Favoritas" detail={songCount(favoriteTracks.length)} on={selectedView === "favorites" && !query} onClick={() => choose("favorites")}
          art={<span className="grid size-14 shrink-0 place-items-center bg-[linear-gradient(135deg,var(--color-accent),var(--color-accent-wash))] text-accent-ink"><Heart size={22} fill="currentColor" aria-hidden="true" /></span>} />}
        {catalog.categories.map(item => {
          const songs = counts.get(item.id) ?? [];
          return <CategoryTile key={item.id} name={item.name} detail={songCount(songs.length)} on={selectedView === item.id && !query} onClick={() => choose(item.id)}
            art={<Cover src={songs.find(song => song.cover)?.cover ?? ""} sizes="56px" className="size-14" />} />;
        })}
      </ul>
    </div>

    {query.trim()
      ? <SongList title={`Resultados para «${query.trim()}»`} tracks={results} context={`Búsqueda: ${query.trim()}`}
        empty="No encontramos canciones con esa búsqueda. Probá con otra palabra." />
      : selectedView === "downloads"
        ? <SongList title="Descargadas" tracks={downloaded} context="Descargadas" detail={`${megabytes.toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`} empty="Descargá canciones para escucharlas sin conexión." />
      : selectedView === "favorites"
        ? <SongList title="Tus favoritas" tracks={favoriteTracks} context="Tus favoritas" empty="Guardá canciones en favoritas para encontrarlas acá." />
        : category
          ? <SongList title={category.name} tracks={counts.get(category.id) ?? []} context={category.name} downloadable empty="Esta categoría todavía no tiene canciones." />
          : <>
            {top.length > 0 && <Shelf title="Más escuchadas">
              <ol className="m-0 grid list-none gap-x-6 p-0 lg:grid-cols-2">
                {top.map((track, n) => <TrackRow key={track.id} track={track} rank={n + 1} list={top.map(item => item.id)} context="Más escuchadas" />)}
              </ol>
            </Shelf>}
            {favoriteTracks.length > 0 && <Shelf title="Tus favoritas" className="lg:order-1" action={<SeeAll onClick={() => choose("favorites")} label="Ver todas tus favoritas" />}>
              <CardRow tracks={favoriteTracks.slice(0, 12)} context="Tus favoritas" />
            </Shelf>}
            {seed && related.length > 0 && <Shelf title={`Parecidas a «${seed.title}»`} className="lg:order-1">
              <CardRow tracks={related} context={`Parecidas a ${seed.title}`} />
            </Shelf>}
            <SongList title="Todas las canciones" tracks={all} context="Todas las canciones" empty="" className="lg:order-2" />
          </>}
  </div>;
}

function Shelf({ title, action, className = "", children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`grid grid-cols-1 content-start gap-3 lg:col-span-12 ${panel} ${className}`}>
    <div className="flex items-end justify-between gap-4">
      <h2 className="m-0 truncate text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
      {action}
    </div>
    {children}
  </section>;
}

function SeeAll({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" onClick={onClick} aria-label={label}
    className="min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline">Ver todas</button>;
}

function CardRow({ tracks, context }: { tracks: PublicTrack[]; context: string }) {
  const ids = tracks.map(track => track.id);
  return <ul className="m-0 flex list-none snap-x gap-4 overflow-x-auto overscroll-x-contain pt-1 pb-2 [scrollbar-width:none] max-lg:-mx-4 max-lg:scroll-px-4 max-lg:px-4 sm:max-lg:-mx-6 sm:max-lg:scroll-px-6 sm:max-lg:px-6">
    {tracks.map(track => <TrackCard key={track.id} track={track} list={ids} context={context} />)}
  </ul>;
}

/**
 * A category as a tile: its picture flush on the left, its name and how many songs. Pressed, it fills with the accent. Like the pills it
 * replaces, it filters the page.
 */
function CategoryTile({ name, detail, on, art, onClick }: { name: string; detail: string; on: boolean; art: ReactNode; onClick: () => void }) {
  return <li>
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`group flex h-full min-h-14 w-full items-center gap-2 overflow-hidden rounded-field pr-2 text-left transition-[background-color,color,translate] duration-200 ease-out hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 max-sm:[&>:first-child]:size-10 sm:gap-3 sm:pr-3 ${on ? "bg-accent text-accent-ink" : "bg-ink/8 text-ink hover:bg-ink/14"}`}>
      {art}
      <span className="grid min-w-0">
        <span className="wrap-anywhere text-sm leading-tight font-bold">{name}</span>
        <span className={`text-xs ${on ? "text-accent-ink/75" : "text-muted"}`}>{detail}</span>
      </span>
    </button>
  </li>;
}

/** A titled list of songs with «play» and «shuffle» for all of them. */
function SongList({ title, tracks, context, empty, detail, downloadable, className = "" }: { title: string; tracks: PublicTrack[]; context: string; empty: string; detail?: string; downloadable?: boolean; className?: string }) {
  const { playList, download, downloadBusy, downloads, offlineEnabled, account } = usePlayer();
  const ids = tracks.map(track => track.id);
  return <section className={`grid grid-cols-1 content-start gap-3 lg:col-span-12 ${panel} ${className}`}>
    <div className="flex items-center justify-between gap-4">
      <div className="grid min-w-0">
        <h2 className="m-0 wrap-anywhere text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        <p className="m-0 text-sm text-muted">{songCount(tracks.length)}{detail && ` · ${detail}`}</p>
      </div>
      {tracks.length > 0 && <div className="flex shrink-0 items-center gap-2">
        {downloadable && offlineEnabled && tracks.some(track => !downloads[track.id]) &&
          <button type="button" disabled={account.loading || tracks.some(track => downloadBusy.includes(track.id))}
            onClick={() => download(tracks)} aria-label={`Descargar ${title}`} title="Descargar categoría"
            className="grid size-12 place-items-center rounded-full text-muted ring-1 ring-line-strong hover:bg-ink/8 disabled:opacity-50">
            <ArrowDownToLine size={20} aria-hidden="true" />
          </button>}
        <button type="button" onClick={() => playList(ids, undefined, context, { shuffle: true })} aria-label={`Escuchar ${title} en orden aleatorio`}
          className="grid size-12 place-items-center rounded-full text-muted ring-1 ring-line-strong transition-[color,scale] duration-150 hover:text-ink active:scale-92 motion-reduce:active:scale-100">
          <Shuffle size={20} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => playList(ids, undefined, context, { shuffle: false })} aria-label={`Escuchar ${title}`}
          className="grid size-12 place-items-center rounded-full bg-accent text-accent-ink transition-[background-color,scale] duration-150 hover:bg-accent-hover active:scale-92 motion-reduce:active:scale-100">
          <Play size={22} fill="currentColor" className="translate-x-px" aria-hidden="true" />
        </button>
      </div>}
    </div>
    {tracks.length
      ? <ol className="m-0 grid list-none p-0">{tracks.map(track => <TrackRow key={track.id} track={track} list={ids} context={context} />)}</ol>
      : empty && <p className="m-0 rounded-card bg-surface px-5 py-8 text-center text-muted lg:bg-sunken">{empty}</p>}
  </section>;
}
