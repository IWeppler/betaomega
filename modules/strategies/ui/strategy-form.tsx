"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { EditorFrame, ImageField } from "@/platform/panel";
import {
  severities,
  severityInfo,
  withoutStrategy,
  withStrategy,
  type Strategy,
  type StrategyList,
} from "../domain/strategy";
import { Button, Field, fieldClass, Notice } from "./controls";
import { SolutionPicker } from "./solution-picker";
import type { Solutions } from "./use-strategies";

type Example = { key: number; text: string };
let exampleKey = 0;
const examplesOf = (items: string[]) =>
  (items.length ? items : [""]).map((text) => ({ key: exampleKey++, text }));

/**
 * Edits one strategy in the side sheet: its two pictures, name, severity, description, examples and its solution (a text and the
 * voces sagradas that solve it, both optional). `save` stores the whole list and throws a message for the person; the server checks everything again.
 */
export function StrategyForm({
  siteId,
  list,
  strategy,
  isNew,
  solutions,
  save,
  onDone,
}: {
  siteId: string;
  list: StrategyList;
  strategy: Strategy;
  isNew: boolean;
  solutions: Solutions | null;
  save: (next: StrategyList, message: string) => Promise<void>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(strategy);
  const [examples, setExamples] = useState<Example[]>(() =>
    examplesOf(strategy.examples),
  );
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const title = draft.name || "Nueva estrategia";
  const set = <K extends keyof Strategy>(key: K, value: Strategy[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const onBusy = (on: boolean) =>
    setUploading((count) => count + (on ? 1 : -1));

  const run = async (next: StrategyList, message: string) => {
    setBusy(true);
    setError("");
    try {
      await save(next, message);
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };
  const submit = () => {
    const name = draft.name.trim() || "la estrategia";
    const verb = isNew ? "creó" : "guardó";
    void run(
      withStrategy(list, { ...draft, examples: examples.map((e) => e.text) }),
      `Se ${verb} ${name}${draft.published ? "" : " como borrador"}.`,
    );
  };

  if (confirmDelete)
    return (
      <EditorFrame
        title={`Eliminar ${title}`}
        onClose={() => setConfirmDelete(false)}
      >
        <div className="grid gap-4">
          <p className="m-0 text-muted">
            {title} se elimina del panel y del sitio. Podés deshacerlo desde el
            aviso que aparece abajo.
          </p>
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => setConfirmDelete(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() =>
                void run(
                  withoutStrategy(list, strategy.id),
                  `Se eliminó ${title}.`,
                )
              }
            >
              {busy ? "Eliminando…" : `Eliminar ${title}`}
            </Button>
          </div>
        </div>
      </EditorFrame>
    );

  const disabled = busy || uploading > 0;
  return (
    <EditorFrame
      title={isNew ? "Nueva estrategia" : title}
      onClose={onDone}
      onDelete={isNew ? undefined : () => setConfirmDelete(true)}
    >
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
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
            Las dos partes son opcionales.
          </p>
          <Field
            label="Texto"
            hint="Se muestra arriba de los links."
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
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={disabled}>
            {busy ? "Guardando…" : uploading ? "Subiendo imagen…" : "Guardar"}
          </Button>
          <Button disabled={busy} onClick={onDone}>
            Cancelar
          </Button>
        </div>
      </form>
    </EditorFrame>
  );
}
