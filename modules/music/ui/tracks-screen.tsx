"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState, PageHeader, Paged, SearchBox, SideSheet, usePanel, useSite } from "@/platform/panel";
import { deferChange, offerUndo } from "@/shared/ui/undo";
import { filterTracks, formatDuration, sortCategories, sortTracks, tracksPerCategory, type Catalog, type Track, type TrackInput } from "../domain/catalog";
import { Button, fieldClass, Notice } from "./controls";
import { TrackForm, trackNames } from "./track-form";
import { useMusic } from "./use-music";

const cell = "h-11 px-3 align-middle";

/** What a song's form would send to save it back as it is (the undo of an edit). */
const inputOf = (catalog: Catalog, track: Track): TrackInput => ({
  ...trackNames(catalog, track), title: track.title, trackNumber: track.trackNumber, audioPath: track.audioPath,
  durationSeconds: track.durationSeconds, cover: track.cover, lyrics: track.lyrics, published: track.published,
});

/**
 * The panel section of a music site: the songs with a search and a filter by category, and each song's form in the side sheet. Every change can be
 * undone from the notice: a new song is deleted, an edit saved back (with the new audio: the old one is already gone), and a deletion waits a few
 * seconds before it is made, because it also deletes the audio.
 */
export function TracksScreen() {
  const site = useSite();
  const { flushRef } = usePanel();
  const music = useMusic(site.id);
  const { catalog, error, load } = music;
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [editing, setEditing] = useState<{ track: Track | null; key: string } | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);

  const shown = (catalog?.tracks ?? []).filter(track => !leaving.includes(track.id));
  const rows = catalog ? filterTracks(sortTracks(shown, catalog.albums), { query, categoryId }) : [];
  const counts = catalog ? tracksPerCategory({ categories: catalog.categories, tracks: shown }) : {};
  const drafts = shown.filter(track => !track.published).length;
  const categoryNames = (track: Track) => catalog?.categories.filter(item => track.categoryIds.includes(item.id)).map(item => item.name).join(", ") || "—";

  const save = (track: Track | null) => async (input: TrackInput) => {
    if (!track) {
      const created = await music.createTrack(crypto.randomUUID(), input);
      offerUndo(`Se agregó «${created.title}».`, async () => { await music.removeTrack(created.id); });
      return;
    }
    const before = inputOf(catalog!, track);
    const saved = await music.updateTrack(track.id, track.revision, input);
    offerUndo(`Se guardó «${saved.title}».`, async () => {
      try { await music.updateTrack(saved.id, saved.revision, { ...before, audioPath: saved.audioPath, durationSeconds: saved.durationSeconds, published: before.published && Boolean(saved.audioPath) }); }
      catch { throw new Error("No se pudo deshacer: otra persona cambió esta canción después."); }
    });
  };

  const erase = (track: Track) => {
    setEditing(null);
    setLeaving(ids => [...ids, track.id]);
    deferChange({
      message: `Se va a eliminar «${track.title}» con su audio.`,
      commit: async () => { await music.removeTrack(track.id); return `Se eliminó «${track.title}».`; },
      onSettled: () => setLeaving(ids => ids.filter(id => id !== track.id)),
    });
  };

  const open = (track: Track | null) => void flushRef.current().then(ok => { if (ok) setEditing({ track, key: track?.id ?? crypto.randomUUID() }); });

  return <>
    <PageHeader
      title="Canciones"
      description={catalog ? `${shown.length === 1 ? "Una canción" : `${shown.length} canciones`}${drafts ? `; ${drafts} sin publicar (no se escuchan en el sitio)` : ""}.` : undefined}
      actions={catalog && <Button variant="primary" onClick={() => open(null)}><Plus size={18} aria-hidden="true" />Nueva canción</Button>}
    />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {!catalog && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {catalog && (shown.length === 0
      ? <EmptyState title="Todavía no hay canciones" text="Cargá la primera con el botón Nueva canción. El artista, el álbum y las categorías se crean ahí mismo." />
      : <section className="grid gap-3" aria-label="Lista de canciones">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
          <SearchBox value={query} onChange={setQuery} label="Buscar por título" />
          <label className="grid">
            <span className="sr-only">Categoría</span>
            <select className={fieldClass} value={categoryId} onChange={event => setCategoryId(event.target.value)}>
              <option value="">Todas las categorías ({shown.length})</option>
              {sortCategories(catalog.categories).map(item => <option key={item.id} value={item.id}>{item.name} ({counts[item.id] ?? 0})</option>)}
            </select>
          </label>
        </div>
        {rows.length === 0 && <EmptyState title="No encontramos esa canción" text="Probá con otra búsqueda o con otra categoría." />}
        {rows.length > 0 && <Paged rows={rows} resetKey={`${query}|${categoryId}`}>{page =>
          <table className="w-full table-fixed border-collapse text-left">
            <thead><tr>
              <th scope="col" className="border-b border-line px-3 py-2 text-xs font-medium text-muted">Título</th>
              <th scope="col" className="hidden border-b border-line px-3 py-2 text-xs font-medium text-muted sm:table-cell">Categorías</th>
              <th scope="col" className="w-20 border-b border-line px-3 py-2 text-xs font-medium text-muted">Duración</th>
              <th scope="col" className="w-28 border-b border-line px-3 py-2 text-xs font-medium text-muted">Estado</th>
            </tr></thead>
            <tbody>
              {page.map(track => <tr key={track.id} aria-selected={editing?.track?.id === track.id} className="border-line not-first:border-t hover:bg-sunken/60 aria-selected:bg-accent-soft">
                <th scope="row" className={`${cell} pl-1 font-medium`}>
                  <button type="button" onClick={() => open(track)} className="flex min-h-10 w-full items-center gap-2 rounded-control px-2 text-left text-ink">
                    {track.trackNumber && <span className="w-6 shrink-0 text-right text-sm text-muted tabular-nums">{track.trackNumber}</span>}
                    <span className="truncate">{track.title}</span>
                  </button>
                </th>
                <td className={`${cell} hidden truncate text-muted sm:table-cell`}>{categoryNames(track)}</td>
                <td className={`${cell} text-muted tabular-nums`}>{formatDuration(track.durationSeconds)}</td>
                <td className={cell}>{track.published
                  ? <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">Publicada</span>
                  : <span className="rounded-full bg-sunken px-2 py-0.5 text-xs font-medium text-muted">{track.audioPath ? "Borrador" : "Sin audio"}</span>}</td>
              </tr>)}
            </tbody>
          </table>}</Paged>}
      </section>)}
    {/* A click outside or Escape asks the open form first (save, discard or keep editing). */}
    <SideSheet onClose={() => void flushRef.current().then(ok => { if (ok) setEditing(null); })}>
      {catalog && editing && <TrackForm key={editing.key} catalog={catalog} track={editing.track} onSave={save(editing.track)}
        onDelete={editing.track ? () => erase(editing.track!) : undefined} onDone={() => setEditing(null)} />}
    </SideSheet>
  </>;
}
