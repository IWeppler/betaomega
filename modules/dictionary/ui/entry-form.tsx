"use client";

import { useState } from "react";
import { EditorFrame, SaveForm, usePanel } from "@/platform/panel";
import { entryLimits, entryName, wordKinds, type Entry, type EntryInput, type WordKind } from "../domain/entry";
import { Field, fieldClass } from "./controls";

/**
 * Edits one entry in the side sheet: the word in yhwhnez, its meaning in Spanish, its kind and an optional note. Saves only with Guardar;
 * leaving with changes asks first (SaveForm, registered in the panel's `flushRef`). `save` throws a message for the person; the server checks
 * everything again.
 */
export function EntryForm({ entry, onSave, onDelete, onDone }: {
  /** Null for a new entry. */
  entry: Entry | null;
  onSave: (input: EntryInput) => Promise<void>;
  onDelete?: () => void;
  onDone: () => void;
}) {
  const { flushRef, busy } = usePanel();
  const [error, setError] = useState("");
  const title = entry ? entryName(entry) : "Nueva palabra";
  const close = () => void flushRef.current().then(ok => { if (ok) onDone(); });
  const save = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    setError("");
    try {
      await onSave({ word: text("word"), meaning: text("meaning"), kind: text("kind") as WordKind, note: text("note") });
      // The form closes after the save, so SaveForm's question on leaving finds nothing pending.
      queueMicrotask(onDone);
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    }
  };
  return <EditorFrame title={title} onClose={close} onDelete={onDelete}>
    <SaveForm onSave={save} changes="" paused={busy} error={error} registerRef={flushRef}>
      <div className="mb-4 grid gap-4">
        <Field label="Palabra en yhwhnez" hint="Si todavía no la sabés, dejala vacía: queda como borrador «Por traducir» y no se ve en el sitio." htmlFor="entry-word">
          <input id="entry-word" name="word" className={fieldClass} maxLength={entryLimits.word} defaultValue={entry?.word} autoFocus={!entry || !entry.word} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Significado en español" hint="Si tiene dos significados distintos, cargá dos palabras." htmlFor="entry-meaning">
          <input id="entry-meaning" name="meaning" className={fieldClass} required maxLength={entryLimits.meaning} defaultValue={entry?.meaning} autoComplete="off" />
        </Field>
        <Field label="Tipo de palabra" htmlFor="entry-kind">
          <select id="entry-kind" name="kind" className={fieldClass} required defaultValue={entry?.kind ?? ""}>
            <option value="" disabled>Elegí un tipo</option>
            {wordKinds.map(kind => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </Field>
        <Field label="Nota (opcional)" hint="Un ejemplo de uso o una aclaración. Se ve en el diccionario." htmlFor="entry-note">
          <textarea id="entry-note" name="note" className={`${fieldClass} field-sizing-content min-h-20`} rows={3} maxLength={entryLimits.note} defaultValue={entry?.note} />
        </Field>
      </div>
    </SaveForm>
  </EditorFrame>;
}
