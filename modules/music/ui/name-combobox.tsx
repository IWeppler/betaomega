"use client";

import { Plus, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { canonicalName, nameKey } from "../domain/catalog";
import { fieldClass } from "./controls";

// Comboboxes of names that also create: focusing one lists what exists, typing filters it (ignoring case and accents), and when nothing matches
// it offers to create the typed name. The server finds each name or creates it on save (modules/music/data/catalog.ts). ARIA 1.2 combobox
// pattern with a listbox popup: arrows move, Enter picks, Escape closes.

type Option = { label: string; create: boolean };

/** The options for what is typed: the existing names that contain it, or creating it when none is exactly it. */
function optionsFor(typed: string, suggestions: readonly string[], taken: readonly string[]): Option[] {
  const key = nameKey(typed);
  const isTaken = (name: string) => taken.some(item => nameKey(item) === nameKey(name));
  const matches = suggestions.filter(name => !isTaken(name) && nameKey(name).includes(key)).map(label => ({ label, create: false }));
  const exists = suggestions.some(name => nameKey(name) === key) || isTaken(typed);
  return key && !exists ? [...matches, { label: typed.replace(/\s+/g, " ").trim(), create: true }] : matches;
}

/** The popup's state and keys. `closeOnPick` closes it after a pick (one name); several names keep it open for the next one. */
function useListbox(options: Option[], pick: (label: string) => void, closeOnPick: boolean) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const current = Math.min(active, Math.max(options.length - 1, 0));
  const choose = (label: string) => { pick(label); setActive(0); if (closeOnPick) setOpen(false); };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive(Math.min(current + 1, options.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(current - 1, 0)); }
    else if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    else if (event.key === "Enter" && open && options[current]) { event.preventDefault(); choose(options[current].label); }
  };
  return { open, setOpen, current, setActive, onKeyDown, choose };
}

function OptionList({ id, label, options, current, createLabel, onHover, onPick }: {
  id: string; label: string; options: Option[]; current: number; createLabel: string; onHover: (n: number) => void; onPick: (label: string) => void;
}) {
  return <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-20 mt-1 grid max-h-64 overflow-y-auto rounded-field border border-line-strong bg-surface p-1 shadow-lg">
    {options.map((option, n) => <li key={`${option.create}-${option.label}`} id={`${id}-opt-${n}`} role="option" aria-selected={n === current}
      className="flex min-h-10 cursor-pointer items-center gap-2 rounded-control px-2.5 text-ink aria-selected:bg-sunken"
      onMouseDown={event => event.preventDefault()} onMouseEnter={() => onHover(n)} onClick={() => onPick(option.label)}>
      {option.create ? <><Plus size={16} aria-hidden="true" className="shrink-0 text-muted" /><span>{createLabel} «{option.label}»</span></> : option.label}
    </li>)}
  </ul>;
}

/** One name (the artist, the album). `value` is what is typed; picking an option writes the stored spelling. */
export function NameCombobox({ id, label, value, onChange, suggestions, placeholder, createLabel = "Crear", maxLength }: {
  id: string; label: string; value: string; onChange: (value: string) => void; suggestions: readonly string[];
  placeholder?: string; createLabel?: string; maxLength: number;
}) {
  const listId = useId();
  const options = optionsFor(value, suggestions, []).filter(option => !(option.create && !value.trim()));
  const box = useListbox(options, label => onChange(canonicalName(label, suggestions)), true);
  const showing = box.open && options.length > 0;
  return <div className="relative">
    <input id={id} role="combobox" aria-expanded={showing} aria-controls={`${listId}-list`} aria-autocomplete="list"
      aria-activedescendant={showing ? `${listId}-opt-${box.current}` : undefined}
      className={fieldClass} value={value} maxLength={maxLength} placeholder={placeholder} autoComplete="off"
      onFocus={() => box.setOpen(true)} onClick={() => box.setOpen(true)}
      onChange={event => { onChange(event.target.value); box.setActive(0); box.setOpen(true); }}
      onBlur={() => { box.setOpen(false); if (value.trim()) onChange(canonicalName(value, suggestions)); }}
      onKeyDown={box.onKeyDown} />
    {showing && <OptionList id={listId} label={label} options={options} current={box.current} createLabel={createLabel} onHover={box.setActive} onPick={box.choose} />}
  </div>;
}

/** Several names as chips (the categories of a song). Backspace on the empty field takes the last one off. */
export function NamesCombobox({ id, label, value, onChange, suggestions, placeholder, createLabel = "Crear", max, maxLength }: {
  id: string; label: string; value: string[]; onChange: (value: string[]) => void; suggestions: readonly string[];
  placeholder?: string; createLabel?: string; max: number; maxLength: number;
}) {
  const listId = useId();
  const [draft, setDraft] = useState("");
  const full = value.length >= max;
  const options = optionsFor(draft, suggestions, value);
  const add = (typed: string) => {
    setDraft("");
    const name = canonicalName(typed, suggestions);
    if (!nameKey(name) || full || value.some(item => nameKey(item) === nameKey(name))) return;
    onChange([...value, name]);
  };
  const box = useListbox(options, add, false);
  const showing = box.open && !full && options.length > 0;
  return <div className="relative">
    <div className={`${fieldClass} flex min-h-11 flex-wrap items-center gap-1.5 py-1.5 focus-within:outline-2 focus-within:outline-focus`}>
      {value.map(name => <span key={name} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-sunken pr-1 pl-3 text-sm font-medium text-ink">
        {name}
        <button type="button" aria-label={`Quitar ${name}`} onClick={() => onChange(value.filter(item => item !== name))}
          className="grid size-6 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"><X size={14} aria-hidden="true" /></button>
      </span>)}
      <input id={id} role="combobox" aria-expanded={showing} aria-controls={`${listId}-list`} aria-autocomplete="list"
        aria-activedescendant={showing ? `${listId}-opt-${box.current}` : undefined}
        className="min-w-32 flex-1 border-0 bg-transparent px-1 py-1 text-ink outline-none disabled:opacity-55"
        value={draft} maxLength={maxLength} disabled={full} autoComplete="off" placeholder={value.length ? "Agregar otra" : placeholder}
        onFocus={() => box.setOpen(true)} onClick={() => box.setOpen(true)}
        onChange={event => { setDraft(event.target.value); box.setActive(0); box.setOpen(true); }}
        onBlur={() => { box.setOpen(false); if (draft.trim()) add(draft); }}
        onKeyDown={event => {
          if (event.key === "Enter" && !(box.open && options.length)) { event.preventDefault(); if (draft.trim()) add(draft); return; }
          if (event.key === "Backspace" && !draft && value.length) { onChange(value.slice(0, -1)); return; }
          box.onKeyDown(event);
        }} />
    </div>
    {showing && <OptionList id={listId} label={label} options={options} current={box.current} createLabel={createLabel} onHover={box.setActive} onPick={box.choose} />}
  </div>;
}
