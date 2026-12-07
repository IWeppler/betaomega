"use client";

import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState } from "react";
import { EditorFrame, EmptyState, PageHeader, SaveForm, SideSheet, usePanel, useSite } from "@/platform/panel";
import { showToast } from "@/shared/ui/toast-store";
import { deferChange, offerUndo } from "@/shared/ui/undo";
import { musicLimits, sortCategories, tracksPerCategory, type Category, type CategoryInput } from "../domain/catalog";
import { Button, Field, fieldClass, Notice } from "./controls";
import { useMusic } from "./use-music";

/** Edits one category's name. Its address on the site stays when it is renamed. */
function CategoryForm({ category, onSave, onDelete, onDone }: { category: Category | null; onSave: (input: CategoryInput) => Promise<void>; onDelete?: () => void; onDone: () => void }) {
  const { flushRef, busy } = usePanel();
  const [error, setError] = useState("");
  const close = () => void flushRef.current().then(ok => { if (ok) onDone(); });
  const save = async (form: HTMLFormElement) => {
    setError("");
    try {
      await onSave({ name: String(new FormData(form).get("name") ?? "") });
      queueMicrotask(onDone);
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    }
  };
  return <EditorFrame title={category?.name ?? "Nueva categoría"} onClose={close} onDelete={onDelete}>
    <SaveForm onSave={save} changes="" paused={busy} error={error} registerRef={flushRef}>
      <div className="mb-4 grid gap-4">
        <Field label="Nombre" hint="Por ejemplo Himnos o Traducciones. Una canción puede estar en varias." htmlFor="category-name">
          <input id="category-name" name="name" className={fieldClass} required maxLength={musicLimits.name} defaultValue={category?.name} autoFocus autoComplete="off" />
        </Field>
      </div>
    </SaveForm>
  </EditorFrame>;
}

/**
 * The categories of a music site, in the order the site shows them. Songs also create categories when they name a new one. Deleting a category
 * keeps its songs, only without it; it waits a few seconds, because the links to its songs cannot be put back.
 */
export function CategoriesScreen() {
  const site = useSite();
  const { flushRef } = usePanel();
  const music = useMusic(site.id);
  const { catalog, error, load } = music;
  const [editing, setEditing] = useState<{ category: Category | null; key: string } | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);

  const list = sortCategories((catalog?.categories ?? []).filter(item => !leaving.includes(item.id)));
  const counts = catalog ? tracksPerCategory(catalog) : {};

  const save = (category: Category | null) => async (input: CategoryInput) => {
    if (!category) {
      const created = await music.createCategory(crypto.randomUUID(), input);
      offerUndo(`Se agregó la categoría «${created.name}».`, async () => { await music.removeCategory(created.id); });
      return;
    }
    const saved = await music.updateCategory(category.id, category.revision, input);
    offerUndo(`Se guardó «${saved.name}».`, async () => {
      try { await music.updateCategory(saved.id, saved.revision, { name: category.name }); }
      catch { throw new Error("No se pudo deshacer: otra persona cambió esta categoría después."); }
    });
  };

  const move = async (from: number, to: number) => {
    const before = list.map(item => item.id);
    const after = [...before];
    after.splice(to, 0, ...after.splice(from, 1));
    setMoving(true);
    try {
      await music.orderCategories(after);
      offerUndo(`Se movió «${list[from].name}».`, async () => { await music.orderCategories(before); });
    } catch (failure) {
      showToast((failure as Error).message);
    } finally { setMoving(false); }
  };

  const erase = (category: Category) => {
    setEditing(null);
    setLeaving(ids => [...ids, category.id]);
    const songs = counts[category.id] ?? 0;
    deferChange({
      message: `Se va a eliminar «${category.name}»${songs ? `; ${songs === 1 ? "su canción queda" : `sus ${songs} canciones quedan`}, sin esta categoría` : ""}.`,
      commit: async () => { await music.removeCategory(category.id); return `Se eliminó «${category.name}».`; },
      onSettled: () => setLeaving(ids => ids.filter(id => id !== category.id)),
    });
  };

  const open = (category: Category | null) => void flushRef.current().then(ok => { if (ok) setEditing({ category, key: category?.id ?? crypto.randomUUID() }); });
  const arrow = "grid size-10 place-items-center rounded-control text-muted hover:bg-sunken hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";

  return <>
    <PageHeader title="Categorías" description="El orden de esta lista es el del sitio. Las canciones también crean categorías al escribir una nueva."
      actions={catalog && <Button variant="primary" onClick={() => open(null)}><Plus size={18} aria-hidden="true" />Nueva categoría</Button>} />
    {error && <div className="mb-3 grid justify-items-start gap-2"><Notice>{error}</Notice><Button onClick={() => void load()}>Reintentar</Button></div>}
    {!catalog && !error && <p className="text-muted" aria-busy="true">Cargando…</p>}
    {catalog && (list.length === 0
      ? <EmptyState title="Todavía no hay categorías" text="Creá la primera, por ejemplo Himnos, con el botón Nueva categoría." />
      : <ol className="m-0 grid list-none gap-0 rounded-card border border-line bg-surface p-0" aria-label="Categorías en orden">
        {list.map((category, n) => <li key={category.id} className="flex items-center gap-2 border-line px-2 not-first:border-t">
          <button type="button" onClick={() => open(category)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control px-2 text-left">
            <span className="truncate font-medium text-ink">{category.name}</span>
            <span className="shrink-0 text-sm text-muted">{counts[category.id] === 1 ? "1 canción" : `${counts[category.id] ?? 0} canciones`}</span>
          </button>
          <button type="button" className={arrow} disabled={moving || n === 0} onClick={() => void move(n, n - 1)} aria-label={`Subir ${category.name}`}><ArrowUp size={18} aria-hidden="true" /></button>
          <button type="button" className={arrow} disabled={moving || n === list.length - 1} onClick={() => void move(n, n + 1)} aria-label={`Bajar ${category.name}`}><ArrowDown size={18} aria-hidden="true" /></button>
        </li>)}
      </ol>)}
    <SideSheet onClose={() => void flushRef.current().then(ok => { if (ok) setEditing(null); })}>
      {catalog && editing && <CategoryForm key={editing.key} category={editing.category} onSave={save(editing.category)}
        onDelete={editing.category ? () => erase(editing.category!) : undefined} onDone={() => setEditing(null)} />}
    </SideSheet>
  </>;
}
