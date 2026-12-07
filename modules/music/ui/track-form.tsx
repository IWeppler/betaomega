"use client";

import { useState } from "react";
import { EditorFrame, ImageField, SaveForm, usePanel, useSite } from "@/platform/panel";
import { musicLimits, type Catalog, type Track, type TrackInput } from "../domain/catalog";
import { AudioField, type AudioValue } from "./audio-field";
import { Field, fieldClass } from "./controls";
import { LyricsField } from "./lyrics-field";
import { NameCombobox, NamesCombobox } from "./name-combobox";

/** The names a song form starts with: the song's own, or, for a new one, the only artist and album when there is just one of each. */
export function trackNames(catalog: Catalog, track: Track | null) {
  const album = track ? catalog.albums.find(item => item.id === track.albumId) : catalog.albums.length === 1 ? catalog.albums[0] : undefined;
  const artist = album ? catalog.artists.find(item => item.id === album.artistId) : catalog.artists.length === 1 ? catalog.artists[0] : undefined;
  const categories = track ? catalog.categories.filter(item => track.categoryIds.includes(item.id)).map(item => item.name) : [];
  return { artistName: artist?.name ?? "", albumTitle: album?.title ?? "", categoryNames: categories };
}

/**
 * Edits one song in the side sheet: title, artist and album (comboboxes that also create), number, categories (several, creating new ones by
 * typing), the audio and whether it is published. Saves only with Guardar; leaving with changes asks first. The server checks everything again.
 */
export function TrackForm({ catalog, track, onSave, onDelete, onDone }: {
  catalog: Catalog;
  /** Null for a new song. */
  track: Track | null;
  onSave: (input: TrackInput) => Promise<void>;
  onDelete?: () => void;
  onDone: () => void;
}) {
  const site = useSite();
  const { flushRef, busy } = usePanel();
  const start = trackNames(catalog, track);
  const [artistName, setArtistName] = useState(start.artistName);
  const [albumTitle, setAlbumTitle] = useState(start.albumTitle);
  const [categoryNames, setCategoryNames] = useState(start.categoryNames);
  const [audio, setAudio] = useState<AudioValue>({ path: track?.audioPath ?? null, durationSeconds: track?.durationSeconds ?? null });
  const [cover, setCover] = useState(track?.cover ?? "");
  const [lyrics, setLyrics] = useState(track?.lyrics ?? "");
  const [uploading, setUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [error, setError] = useState("");

  const artistAlbums = catalog.albums.filter(album => {
    const artist = catalog.artists.find(item => item.id === album.artistId);
    return !artistName.trim() || artist?.name.toLocaleLowerCase("es") === artistName.trim().toLocaleLowerCase("es");
  });
  const close = () => void flushRef.current().then(ok => { if (ok) onDone(); });
  const save = async (form: HTMLFormElement) => {
    if (uploading || coverBusy) { setError("Esperá a que termine de subir el archivo."); return false; }
    const data = new FormData(form);
    setError("");
    try {
      await onSave({
        title: String(data.get("title") ?? ""), artistName, albumTitle, categoryNames,
        trackNumber: data.get("trackNumber") ? Number(data.get("trackNumber")) : null,
        audioPath: audio.path, durationSeconds: audio.durationSeconds, cover, lyrics,
        published: data.get("published") === "on",
      });
      queueMicrotask(onDone);
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    }
  };

  return <EditorFrame title={track?.title ?? "Nueva canción"} onClose={close} onDelete={onDelete}>
    <SaveForm onSave={save} changes={JSON.stringify([artistName, albumTitle, categoryNames, audio, cover, lyrics])} paused={busy || uploading || coverBusy} error={error} registerRef={flushRef}>
      <div className="mb-4 grid gap-4">
        <Field label="Título" htmlFor="track-title">
          <input id="track-title" name="title" className={fieldClass} required maxLength={musicLimits.title} defaultValue={track?.title} autoFocus={!track} autoComplete="off" />
        </Field>
        <Field label="Audio" hint="MP3 o M4A, hasta 30 MB. Conviene exportarlo a 128 o 160 kbps y guardar el original aparte." htmlFor="track-audio">
          <AudioField id="track-audio" siteId={site.id} value={audio} onChange={setAudio} onBusy={setUploading} />
        </Field>
        <Field label="Categorías" hint="Elegí una o varias, o escribí una nueva y tocá Enter para crearla." htmlFor="track-categories">
          <NamesCombobox id="track-categories" label="Categorías" value={categoryNames} onChange={setCategoryNames}
            suggestions={catalog.categories.map(item => item.name)} placeholder="Himnos, Traducciones…" createLabel="Crear la categoría"
            max={musicLimits.categories} maxLength={musicLimits.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Artista" htmlFor="track-artist">
            <NameCombobox id="track-artist" label="Artista" value={artistName} onChange={setArtistName} suggestions={catalog.artists.map(item => item.name)}
              createLabel="Crear el artista" maxLength={musicLimits.name} />
          </Field>
          <Field label="Álbum" htmlFor="track-album">
            <NameCombobox id="track-album" label="Álbum" value={albumTitle} onChange={setAlbumTitle} suggestions={artistAlbums.map(item => item.title)}
              createLabel="Crear el álbum" maxLength={musicLimits.title} />
          </Field>
        </div>
        <Field label="Número en el álbum (opcional)" htmlFor="track-number">
          <input id="track-number" name="trackNumber" type="number" inputMode="numeric" min={1} max={musicLimits.trackNumber} className={`${fieldClass} max-w-32`} defaultValue={track?.trackNumber ?? ""} />
        </Field>
        <ImageField label="Portada de la canción (opcional, cuadrada)" value={cover} onChange={setCover} onBusy={setCoverBusy} site={site.id} />
        <p className="-mt-2 m-0 text-sm text-muted">Sin portada propia, el sitio muestra la del álbum.</p>
        <div className="grid gap-1.5">
          <p className="m-0 font-semibold text-ink">Letra (opcional)</p>
          <LyricsField siteId={site.id} audioPath={audio.path} initial={track?.lyrics ?? ""} onChange={setLyrics} />
        </div>
        <label className="flex items-start gap-3 rounded-field border border-line bg-surface p-3">
          <input name="published" type="checkbox" defaultChecked={track?.published ?? false} className="mt-1 size-5 accent-[var(--color-accent)]" />
          <span className="grid gap-0.5"><span className="font-semibold text-ink">Publicada</span><span className="text-sm text-muted">Se escucha en el sitio. Sin audio queda como borrador.</span></span>
        </label>
      </div>
    </SaveForm>
  </EditorFrame>;
}
