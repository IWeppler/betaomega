"use client";

import { FileAudio, Upload } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { formatDuration } from "../domain/catalog";
import { Notice } from "./controls";
import { uploadAudio } from "./use-music";

export type AudioValue = { path: string | null; durationSeconds: number | null };

/**
 * A song's audio: choosing a file uploads it at once, straight to the private bucket, with its progress. The song keeps the new audio only when
 * the form is saved; until then the old one stays. A freshly chosen file can be heard here before saving.
 */
export function AudioField({ id, siteId, value, onChange, onBusy }: { id: string; siteId: string; value: AudioValue; onChange: (value: AudioValue) => void; onBusy: (busy: boolean) => void }) {
  const inputId = id;
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setProgress(0);
    onBusy(true);
    try {
      const uploaded = await uploadAudio(siteId, file, setProgress);
      setPreview({ url: URL.createObjectURL(file), name: file.name });
      onChange(uploaded);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setProgress(null);
      onBusy(false);
    }
  };

  const uploading = progress !== null;
  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-3 rounded-field border border-line-strong bg-surface p-3">
      <FileAudio size={22} aria-hidden="true" className="shrink-0 text-muted" />
      <p className="m-0 min-w-0 flex-1 text-ink">
        {uploading ? `Subiendo… ${Math.round((progress ?? 0) * 100)} %`
          : preview ? <><span className="block truncate font-medium">{preview.name}</span><span className="text-sm text-muted">{formatDuration(value.durationSeconds)} · se guarda con la canción</span></>
          : value.path ? <><span className="block font-medium">Audio cargado</span><span className="text-sm text-muted">{formatDuration(value.durationSeconds)}</span></>
          : <span className="text-muted">Sin audio todavía</span>}
      </p>
      <label htmlFor={inputId} aria-disabled={uploading} className="inline-flex min-h-control cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink hover:bg-sunken aria-disabled:pointer-events-none aria-disabled:opacity-55">
        <Upload size={18} aria-hidden="true" />{value.path ? "Cambiar audio" : "Subir audio"}
      </label>
      <input id={inputId} type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a" className="sr-only" onChange={event => void choose(event)} disabled={uploading} />
    </div>
    {uploading && <progress className="h-2 w-full accent-[var(--color-accent)]" value={progress ?? 0} max={1} aria-label="Progreso de la subida" />}
    {preview && !uploading && <audio controls controlsList="nodownload" src={preview.url} className="w-full" />}
    {error && <Notice>{error}</Notice>}
  </div>;
}
