"use client";

import { Disc3, Plus } from "lucide-react";
import { useState } from "react";
import { EditorFrame, EmptyState, ImageField, PageHeader, SaveForm, SideSheet, usePanel, useSite } from "@/platform/panel";
import { deferChange, offerUndo } from "@/shared/ui/undo";
import { musicLimits, type Album, type AlbumInput, type Catalog } from "../domain/catalog";
import { Button, Field, fieldClass, Notice } from "./controls";
import { NameCombobox } from "./name-combobox";
import { useMusic } from "./use-music";

const artistOf = (catalog: Catalog, album: Album) => catalog.artists.find(item => item.id === album.artistId)?.name ?? "";

/** Edits one album: title, artist (a combobox that also creates), year and cover. */
function AlbumForm({ catalog, album, songs, onSave, onDelete, onDone }: {
  catalog: Catalog; album: Album | null; songs: number; onSave: (input: AlbumInput) => Promise<void>; onDelete?: () => void; onDone: () => void;
}) {
  const site = useSite();
  const { flushRef, busy, setBusy } = usePanel();
  const [artistName, setArtistName] = useState(album ? artistOf(catalog, album) : catalog.artists.length === 1 ? catalog.artists[0].name : "");
  const [cover, setCover] = useState(album?.cover ?? "");
  const [error, setError] = useState("");
  const close = () => void flushRef.current().then(ok => { if (ok) onDone(); });
  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    setError("");
    try {
      await onSave({ title: String(data.get("title") ?? ""), artistName, year: data.get("year") ? Number(data.get("year")) : null, cover });
      queueMicrotask(onDone);
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    }
  };
  return <EditorFrame title={album?.title ?? "Nuevo álbum"} onClose={close} onDelete={onDelete}>
    <SaveForm onSave={save} changes={JSON.stringify([artistName, cover])} paused={busy} error={error} registerRef={flushRef}>
      <div className="mb-4 grid gap-4">
        <Field label="Título" htmlFor="album-title">
          <input id="album-title" name="title" className={fieldClass} required maxLength={musicLimits.title} defaultValue={album?.title} autoFocus={!album} autoComplete="off" />
        </Field>
        <Field label="Artista" htmlFor="album-artist">
          <NameCombobox id="album-artist" label="Artista" value={artistName} onChange={setArtistName} suggestions={catalog.artists.map(item => item.name)}
            createLabel="Crear el artista" maxLength={musicLimits.name} />
        </Field>
        <Field label="Año (opcional)" htmlFor="album-year">
          <input id="album-year" name="year" type="number" inputMode="numeric" min={musicLimits.minYear} max={musicLimits.maxYear} className={`${fieldClass} max-w-32`} defaultValue={album?.year ?? ""} />
        </Field>
        <ImageField label="Portada (cuadrada)" value={cover} onChange={setCover} onBusy={setBusy} site={site.id} />
        {songs > 0 && <p className="m-0 text-sm text-muted">Tiene {songs === 1 ? "una canción" : `${songs} canciones`}. Para eliminarlo, pasalas antes a otro álbum.</p>}
      </div>
    </SaveForm>
  </EditorFrame>;
}

/**
 * The albums of a music site. Songs create their album when they name a new one; here each album gets its cover and year. An album with songs
 * cannot be deleted (the base refuses it): its songs move to another album first.
 */
export function AlbumsScreen() {
  const site = useSite();
  const { flushRef } = usePanel();
  const music = useMusic(site.id);
  const { catalog, error, load } = music;
  const [editing, setEditing] = useState<{ album: Album | null; key: string } | null>(null);

  const songs = (album: Album) => catalog?.tracks.filter(track => track.albumId === album.id).length ?? 0;
  const save = (album: Album | null) => async (input: AlbumInput) => {
    if (!album) {
      const created = await music.createAlbum(crypto.randomUUID(), input);
      offerUndo(`Se agregó el álbum «${created.title}».`, async () => { await music.removeAlbum(created.id); });
      return;
    }
    const before: AlbumInput = { title: album.title, artistName: artistOf(catalog!, album), year: album.year, cover: album.cover };
    const saved = await music.updateAlbum(album.id, album.revision, input);
    offerUndo(`Se guardó el álbum «${saved.title}».`, async () => {
      try { await music.updateAlbum(saved.id, saved.revision, before); }
      catch { throw new Error("No se pudo deshacer: otra persona cambió este álbum después."); }
    });
  };
  const erase = (album: Album) => {
    setEditing(null);
    deferChange({ message: `Se va a eliminar el álbum «${album.title}».`, commit: async () => { await music.removeAlbum(album.id); return `Se eliminó el álbum «${album.title}».`; } });
  };
  const open = (album: Album | null) => void flushRef.current().then(ok => { if (ok) setEditing({ album, key: album?.id ?? crypto.randomUUID() }); });

  return <>
    <PageHeader title="Álbumes" description="La portada, el artista y el año de cada álbum. Las canciones crean su álbum al nombrar uno nuevo."
      actions={catalog && <Button variant="primary" onClick={() => open(null)}><Plus size={18} aria-hidden="true" />Nuevo álbum</Button>} />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {!catalog && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {catalog && (catalog.albums.length === 0
      ? <EmptyState title="Todavía no hay álbumes" text="Se crean solos al cargar una canción, o con el botón Nuevo álbum." />
      : <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3" aria-label="Álbumes">
        {catalog.albums.map(album => <li key={album.id}>
          <button type="button" onClick={() => open(album)} aria-current={editing?.album?.id === album.id}
            className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-3 text-left hover:bg-sunken aria-current:border-accent">
            {album.cover
              // eslint-disable-next-line @next/next/no-img-element -- a panel thumbnail of a photo already optimised on upload
              ? <img src={album.cover} alt="" className="size-16 shrink-0 rounded-control object-cover" />
              : <span className="grid size-16 shrink-0 place-items-center rounded-control bg-sunken text-muted"><Disc3 size={28} aria-hidden="true" /></span>}
            <span className="grid min-w-0 gap-0.5">
              <span className="truncate font-semibold text-ink">{album.title}</span>
              <span className="truncate text-sm text-muted">{artistOf(catalog, album)}{album.year ? ` · ${album.year}` : ""}</span>
              <span className="text-sm text-muted">{songs(album) === 1 ? "1 canción" : `${songs(album)} canciones`}</span>
            </span>
          </button>
        </li>)}
      </ul>)}
    <SideSheet onClose={() => void flushRef.current().then(ok => { if (ok) setEditing(null); })}>
      {catalog && editing && <AlbumForm key={editing.key} catalog={catalog} album={editing.album} onSave={save(editing.album)}
        onDelete={editing.album && !songs(editing.album) ? () => erase(editing.album!) : undefined}
        songs={editing.album ? songs(editing.album) : 0} onDone={() => setEditing(null)} />}
    </SideSheet>
  </>;
}
