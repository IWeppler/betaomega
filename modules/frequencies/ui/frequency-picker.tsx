"use client";

import { Check, ChevronsUpDown, Search } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { Dialog } from "@/shared/ui/dialog";
import { findFrequencies, frequencyLabel, type Frequency } from "../domain/conversion";

export function FrequencyPicker({ label, value, onChange, className }: {
  label: string;
  value: Frequency;
  onChange: (frequency: Frequency) => void;
  className: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const matches = open ? findFrequencies(query) : [];
  const active = matches[activeIndex];
  const activeId = active ? `${listId}-${active.number}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function select(frequency: Frequency) {
    onChange(frequency);
    setOpen(false);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !matches.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = activeIndex + (event.key === "ArrowDown" ? 1 : -1);
      setActiveIndex(Math.max(0, Math.min(next, matches.length - 1)));
    }
    if (event.key === "Enter" && active) {
      event.preventDefault();
      select(active);
    }
  }

  return (
    <div className={`min-w-0 ${className}`}>
      <span className="mb-2 block text-sm font-medium text-muted">{label}</span>
      <Dialog
        title={`Frecuencia de ${label.toLowerCase()}`}
        open={open}
        onOpenChange={next => {
          if (next) {
            setQuery("");
            setActiveIndex(value.number - 1);
          }
          setOpen(next);
        }}
        trigger={
          <button type="button" aria-label={`${label}, ${frequencyLabel(value)}`} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-field border border-line-strong bg-surface px-3.5 text-left text-sm font-semibold transition-colors hover:border-accent hover:bg-accent-soft active:bg-accent-wash">
            <span className="min-w-0 wrap-anywhere">{frequencyLabel(value)}</span>
            <ChevronsUpDown size={16} className="shrink-0 text-muted" aria-hidden="true" />
          </button>
        }
      >
        <div className="flex min-h-12 items-center gap-2.5 rounded-field border border-line-strong bg-surface px-3 text-muted focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/35">
          <Search size={17} aria-hidden="true" />
          <input
            role="combobox"
            aria-label="Buscar frecuencia"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            autoComplete="off"
            placeholder="Buscar por número o nombre"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onSearchKeyDown}
            className="min-h-11 w-full bg-transparent text-base text-ink outline-none"
          />
        </div>
        <ul id={listId} role="listbox" aria-label="Frecuencias" className="m-0 max-h-64 list-none overflow-y-auto overscroll-contain p-0">
          {matches.map((frequency, index) => (
            <li
              id={`${listId}-${frequency.number}`}
              key={frequency.number}
              role="option"
              aria-selected={frequency.number === value.number}
              data-active={index === activeIndex}
              onMouseDown={event => event.preventDefault()}
              onClick={() => select(frequency)}
              className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-field px-3 text-sm text-ink hover:bg-sunken data-[active=true]:bg-accent-soft"
            >
              <span className="min-w-0 wrap-anywhere">{frequencyLabel(frequency)}</span>
              {frequency.number === value.number && <Check size={16} className="shrink-0 text-accent-text" aria-hidden="true" />}
            </li>
          ))}
        </ul>
        {!matches.length && <p role="status" className="m-0 px-3 pb-2 text-sm text-muted">No encontramos esa frecuencia.</p>}
      </Dialog>
    </div>
  );
}
