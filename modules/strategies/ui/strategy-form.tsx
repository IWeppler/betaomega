"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorFrame, ImageField, usePanel } from "@/platform/panel";
import {
  severities,
  severityInfo,
  type Strategy,
  type StrategyChange,
} from "../domain/strategy";
import { Button, Field, fieldClass, Notice } from "./controls";
import { SolutionPicker } from "./solution-picker";
import { StrategyConflict, type Solutions } from "./use-strategies";

type Example = { key: number; text: string };
type LeaveChoice = "save" | "discard" | "stay";
let exampleKey = 0;
const examplesOf = (items: string[]) =>
  (items.length ? items : [""]).map((text) => ({ key: exampleKey++, text }));
/** What the form would store, to tell whether anything changed since it opened. */
const snapshot = (strategy: Strategy, examples: string[]) =>
  JSON.stringify({ ...strategy, examples: examples.length ? examples : [""] });

/**
 * Edits one strategy in the side sheet: its two pictures, name, severity, description, examples and its solution (a text and the
 * voces sagradas that solve it, both optional). `save` sends only this strategy, with the version it was opened from, and throws a message for
 * the person; the server checks everything again. When somebody else changed or deleted it meanwhile, the form says so and lets the person
 * load their version, or save (or delete) anyway. Leaving with unsaved changes (a click outside the sheet, Escape, the X, Cancelar, another section, closing the tab) asks first:
 * save, discard or keep editing. The question is registered in the panel's `flushRef`, so whoever closes the form waits for the answer.
 */
export function StrategyForm({
  siteId,
  strategy: opened,
  isNew,
  solutions,
  save,
  onDone,
}: {
  siteId: string;
  strategy: Strategy;
  isNew: boolean;
  solutions: Solutions | null;
  save: (change: StrategyChange, message: string) => Promise<void>;
  onDone: () => void;
}) {
  // The version the edit starts from: what was opened, or somebody else's after "Ver su versión". `exists` is false for a new one.
  const [origin, setOrigin] = useState({ strategy: opened, exists: !isNew });
  const strategy = origin.strategy;
  // Somebody else changed (current) or deleted (null) this strategy after it was opened; undefined when there is no conflict.
  const [conflict, setConflict] = useState<Strategy | null | undefined>(undefined);
  const [draft, setDraft] = useState(strategy);
  const [examples, setExamples] = useState<Example[]>(() =>
    examplesOf(strategy.examples),
  );
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [asking, setAsking] = useState(false);
  const { flushRef } = usePanel();
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dirtyRef = useRef(false);
  const busyRef = useRef(false);
  const answer = useRef<((choice: LeaveChoice) => void) | null>(null);
  const pending = useRef<Promise<boolean> | null>(null);
  const dirty =
    snapshot(draft, examples.map((e) => e.text)) !==
    snapshot(strategy, strategy.examples);
  const title = draft.name || "Nueva estrategia";
  const set = <K extends keyof Strategy>(key: K, value: Strategy[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const onBusy = (on: boolean) =>
    setUploading((count) => count + (on ? 1 : -1));

  const run = async (next: Strategy | null, message: string, force = false) => {
    busyRef.current = true;
    setBusy(true);
    setError("");
    setConflict(undefined);
    try {
      await save({ id: opened.id, strategy: next, base: origin.exists ? origin.strategy : null, force }, message);
      dirtyRef.current = false;
      onDone();
      return true;
    } catch (failure) {
      setBusy(false);
      // Deleting one that somebody else already deleted: nothing left to do.
      if (failure instanceof StrategyConflict && !next && !failure.current) {
        dirtyRef.current = false;
        onDone();
        return true;
      }
      if (failure instanceof StrategyConflict) setConflict(failure.current);
      else setError((failure as Error).message);
      return false;
    } finally {
      busyRef.current = false;
    }
  };
  const submit = (force = false) => {
    const name = draft.name.trim() || "la estrategia";
    const verb = origin.exists ? "guardó" : "creó";
    return run(
      { ...draft, examples: examples.map((e) => e.text) },
      `Se ${verb} ${name}${draft.published ? "" : " como borrador"}.`,
      force,
    );
  };
  /** Drops this person's changes and goes on from what the other person saved. */
  const takeTheirs = (current: Strategy) => {
    setOrigin({ strategy: current, exists: true });
    setDraft(current);
    setExamples(examplesOf(current.examples));
    setConflict(undefined);
  };
  const leaveUnsaved = () => {
    dirtyRef.current = false;
    onDone();
  };

  // The leave question outlives the render that asked it, so it reads the latest state through refs.
  const submitRef = useRef(submit);
  useEffect(() => {
    dirtyRef.current = dirty;
    submitRef.current = submit;
  });

  /** Resolves true when it is fine to close: nothing changed, the changes were saved, or the person chose to discard them. */
  const leave = useCallback((): Promise<boolean> => {
    if (busyRef.current) return Promise.resolve(false);
    if (!dirtyRef.current) return Promise.resolve(true);
    if (pending.current) return pending.current;
    pending.current = (async () => {
      const choice = await new Promise<LeaveChoice>((resolve) => {
        answer.current = resolve;
        setAsking(true);
      });
      pending.current = null;
      if (choice === "stay") return false;
      if (choice === "discard") {
        dirtyRef.current = false;
        return true;
      }
      // Guardar: the browser's own checks first (the name is required), then the server's.
      setConfirmDelete(false);
      if (formRef.current && !formRef.current.reportValidity()) return false;
      return submitRef.current();
    })();
    return pending.current;
  }, []);
  const choose = (choice: LeaveChoice) => {
    const resolve = answer.current;
    answer.current = null;
    setAsking(false);
    resolve?.(choice);
  };
  const close = () => {
    void leave().then((ok) => {
      if (ok) onDone();
    });
  };

  useEffect(() => {
    flushRef.current = leave;
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || busyRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      flushRef.current = async () => true;
      answer.current?.("stay");
      window.removeEventListener("beforeunload", warn);
    };
  }, [flushRef, leave]);
  // A native modal dialog sits in the top layer, above the sheet, while staying inside it for the sheet's focus trap.
  useEffect(() => {
    const element = dialogRef.current;
    if (asking && element && !element.open) element.showModal();
    if (!asking && element?.open) element.close();
  }, [asking]);

  const conflictNotice = conflict !== undefined && (
    <div className="grid gap-3 rounded-card border border-line-strong bg-sunken p-4" role="alert">
      <p className="m-0 text-ink">
        {conflict
          ? `Otra persona cambió ${conflict.name} mientras la editabas. Podés ver su versión (se descarta lo tuyo) o ${confirmDelete ? "eliminarla igual" : "guardar la tuya encima de la suya"}.`
          : "Otra persona eliminó esta estrategia mientras la editabas. Podés volver a crearla con tus cambios o cerrar sin guardar."}
      </p>
      <div className="flex flex-wrap gap-2">
        {conflict ? (
          <>
            <Button disabled={busy} onClick={() => { setConfirmDelete(false); takeTheirs(conflict); }}>Ver su versión</Button>
            <Button variant={confirmDelete ? "danger" : "primary"} disabled={busy}
              onClick={() => void (confirmDelete ? run(null, `Se eliminó ${title}.`, true) : submit(true))}>
              {confirmDelete ? "Eliminar igual" : "Guardar igual"}
            </Button>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={leaveUnsaved}>Cerrar sin guardar</Button>
            <Button variant="primary" disabled={busy} onClick={() => void submit(true)}>Volver a crearla</Button>
          </>
        )}
      </div>
    </div>
  );

  const leaveDialog = (
    <dialog
      ref={dialogRef}
      aria-labelledby="strategy-leave-title"
      aria-describedby="strategy-leave-text"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card border border-line bg-bg p-5 text-ink shadow-lift backdrop:bg-ink/32"
      onCancel={(event) => {
        event.preventDefault();
        choose("stay");
      }}
    >
      <div className="grid gap-3">
        <h3 id="strategy-leave-title" className="m-0 text-lg font-semibold">
          Hay cambios sin guardar
        </h3>
        <p id="strategy-leave-text" className="m-0 text-muted">
          Si cerrás sin guardar, se pierde lo que cambiaste en {title}.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="danger" onClick={() => choose("discard")}>
            Descartar
          </Button>
          <Button autoFocus onClick={() => choose("stay")}>
            Seguir editando
          </Button>
          <Button variant="primary" onClick={() => choose("save")}>
            Guardar
          </Button>
        </div>
      </div>
    </dialog>
  );

  if (confirmDelete)
    return (
      <EditorFrame
        title={`Eliminar ${title}`}
        onClose={() => { setConfirmDelete(false); setConflict(undefined); }}
      >
        <div className="grid gap-4">
          <p className="m-0 text-muted">
            {title} se elimina del panel y del sitio. Podés deshacerlo desde el
            aviso que aparece abajo.
          </p>
          {error && <Notice>{error}</Notice>}
          {conflictNotice}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => { setConfirmDelete(false); setConflict(undefined); }}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={busy || conflict !== undefined}
              onClick={() => void run(null, `Se eliminó ${title}.`)}
            >
              {busy ? "Eliminando…" : `Eliminar ${title}`}
            </Button>
          </div>
        </div>
        {leaveDialog}
      </EditorFrame>
    );

  const disabled = busy || uploading > 0;
  return (
    <EditorFrame
      title={isNew ? "Nueva estrategia" : title}
      onClose={close}
      onDelete={isNew ? undefined : () => setConfirmDelete(true)}
    >
      <form
        ref={formRef}
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <ImageField
            site={siteId}
            label="Imagen de portada"
            value={draft.cover}
            onChange={(value) => set("cover", value || undefined)}
            onBusy={onBusy}
          />
          <ImageField
            site={siteId}
            label="Imagen al pasar el puntero"
            value={draft.hover}
            onChange={(value) => set("hover", value || undefined)}
            onBusy={onBusy}
          />
        </div>
        <Field label="Nombre" htmlFor="strategy-name">
          <input
            id="strategy-name"
            className={fieldClass}
            maxLength={120}
            required
            value={draft.name}
            disabled={busy}
            onChange={(event) => set("name", event.target.value)}
          />
        </Field>
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 font-semibold text-ink">
            Dificultad
          </legend>
          <div className="flex flex-wrap gap-2">
            {severities.map((severity) => (
              <label
                key={severity}
                className="inline-flex min-h-control cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="strategy-severity"
                  className="sr-only"
                  checked={draft.severity === severity}
                  disabled={busy}
                  onChange={() => set("severity", severity)}
                />
                {severityInfo[severity].label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field
          label="Descripción"
          hint="La tarjeta muestra sus primeras líneas; la página de la estrategia, el texto completo."
          htmlFor="strategy-description"
        >
          <textarea
            id="strategy-description"
            className={`${fieldClass} field-sizing-content min-h-32`}
            rows={6}
            maxLength={20000}
            value={draft.description}
            disabled={busy}
            onChange={(event) => set("description", event.target.value)}
          />
        </Field>
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 font-semibold text-ink">
            Ejemplos
          </legend>
          <p className="m-0 text-sm text-muted">
            Uno por cuadro. Los vacíos no se guardan.
          </p>
          <ol className="m-0 grid list-none gap-2 p-0">
            {examples.map((example, n) => (
              <li
                key={example.key}
                className="grid grid-cols-[1fr_auto] items-start gap-2"
              >
                <textarea
                  aria-label={`Ejemplo ${n + 1}`}
                  className={`${fieldClass} field-sizing-content min-h-12`}
                  rows={2}
                  maxLength={1000}
                  value={example.text}
                  disabled={busy}
                  onChange={(event) =>
                    setExamples((current) =>
                      current.map((e) =>
                        e.key === example.key
                          ? { ...e, text: event.target.value }
                          : e,
                      ),
                    )
                  }
                />
                <Button
                  aria-label={`Quitar el ejemplo ${n + 1}`}
                  title="Quitar"
                  className="px-2.5"
                  disabled={busy || examples.length === 1}
                  onClick={() =>
                    setExamples((current) =>
                      current.filter((e) => e.key !== example.key),
                    )
                  }
                >
                  <Trash2 size={18} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
          <div>
            <Button
              disabled={busy}
              onClick={() =>
                setExamples((current) => [
                  ...current,
                  { key: exampleKey++, text: "" },
                ])
              }
            >
              <Plus size={18} aria-hidden="true" />
              Agregar ejemplo
            </Button>
          </div>
        </fieldset>
        <fieldset className="m-0 grid gap-4 border-0 p-0">
          <legend className="mb-1.5 p-0 font-semibold text-ink">
            Solución
          </legend>
          <p className="m-0 -mt-2 text-sm text-muted">
            Todo es opcional. En el sitio, cada texto se muestra aparte y los links van al final.
          </p>
          <Field
            label="Para uno mismo"
            hint="Si quien lee tiene este enemigo estratégico."
            htmlFor="strategy-solution-text"
          >
            <textarea
              id="strategy-solution-text"
              className={`${fieldClass} field-sizing-content min-h-24`}
              rows={4}
              maxLength={5000}
              value={draft.solutionText}
              disabled={busy}
              onChange={(event) => set("solutionText", event.target.value)}
            />
          </Field>
          <Field
            label="Cuando se presencia"
            hint="Si quien lee ve a otra persona con este enemigo estratégico."
            htmlFor="strategy-witness-solution-text"
          >
            <textarea
              id="strategy-witness-solution-text"
              className={`${fieldClass} field-sizing-content min-h-24`}
              rows={4}
              maxLength={5000}
              value={draft.witnessSolutionText}
              disabled={busy}
              onChange={(event) => set("witnessSolutionText", event.target.value)}
            />
          </Field>
          <Field
            label="Link"
            htmlFor="strategy-solution"
            hint={
              solutions
                ? `Las voces sagradas de ${solutions.siteName} que la resuelven, en orden.`
                : "No pudimos leer las voces sagradas."
            }
          >
            <SolutionPicker
              value={draft.solutions}
              onChange={(ids) => set("solutions", ids)}
              options={solutions?.solutions ?? []}
              siteName={solutions?.siteName ?? ""}
              siteUrl={solutions?.siteUrl ?? ""}
              disabled={busy || !solutions}
            />
          </Field>
        </fieldset>
        <label className="flex min-h-control items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={draft.published}
            disabled={busy}
            onChange={(event) => set("published", event.target.checked)}
          />
          <span>
            <strong className="text-ink">Publicada</strong>
            <span className="block text-sm text-muted">
              Para publicarla hacen falta las dos imágenes, la descripción y un
              ejemplo.
            </span>
          </span>
        </label>
        {error && <Notice>{error}</Notice>}
        {conflictNotice}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={disabled || conflict !== undefined}>
            {busy ? "Guardando…" : uploading ? "Subiendo imagen…" : "Guardar"}
          </Button>
          <Button disabled={busy} onClick={close}>
            Cancelar
          </Button>
        </div>
        {leaveDialog}
      </form>
    </EditorFrame>
  );
}
