"use client";

import { ExternalLink, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { psalmOf, type Solution } from "../domain/strategy";
import { fieldClass } from "./controls";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** "26", "salmo 26" or "voz sagrada 026" find the psalm 26; any other text looks in the name. */
function matches(option: Solution, query: string) {
  const q = plain(query);
  if (!q) return true;
  const number = /^(?:salmo\s*)?0*(\d{1,3})$/.exec(q);
  return number
    ? psalmOf(option) === Number(number[1])
    : plain(option.name).includes(q);
}

/**
 * The voces sagradas that solve a strategy: chosen ones as chips, in their order, and a combobox to add more by typing their name or psalm
 * number. Same keys as the panel's other comboboxes (the tonics' herbs): arrows move, Enter picks, Escape closes; Backspace on an empty box
 * takes out the last one.
 */
export function SolutionPicker({
  value,
  onChange,
  options,
  siteName,
  siteUrl,
  disabled,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  options: Solution[];
  siteName: string;
  siteUrl: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const byId = new Map(options.map((option) => [option.id, option]));
  const found = options
    .filter((option) => !value.includes(option.id) && matches(option, query))
    .slice(0, 8);
  const expanded = open && found.length > 0;
  const choose = (option: Solution) => {
    onChange([...value, option.id]);
    setQuery("");
    setActive(0);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % Math.max(found.length, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((a) => (a - 1 + found.length) % Math.max(found.length, 1));
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      choose(found[Math.min(active, found.length - 1)]);
    } else if (event.key === "Escape" && expanded) {
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "Backspace" && !query && value.length)
      onChange(value.slice(0, -1));
  };
  return (
    <div className="grid gap-2">
      {value.length > 0 && (
        <ul
          className="m-0 flex list-none flex-wrap gap-2 p-0"
          aria-label="Soluciones elegidas"
        >
          {value.map((voiceId) => {
            const voice = byId.get(voiceId);
            return (
              <li
                key={voiceId}
                className="inline-flex min-h-control items-center gap-1 rounded-full border border-line-strong bg-surface py-1 pr-1 pl-3 text-ink"
              >
                {voice ? (
                  <a
                    href={`${siteUrl}/${voice.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-ink underline-offset-4 hover:underline"
                    title={`Ver en ${siteName}`}
                  >
                    {voice.name}
                    {!voice.published && (
                      <span className="text-sm text-warn-ink">(borrador)</span>
                    )}
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-warn-ink">Voz que ya no existe</span>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(value.filter((v) => v !== voiceId))}
                  aria-label={`Quitar ${voice?.name ?? "esta voz"}`}
                  className="grid size-8 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink disabled:opacity-55"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="relative">
        <input
          id="strategy-solution"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={expanded ? `${id}-${active}` : undefined}
          className={`${fieldClass} min-h-control`}
          value={query}
          disabled={disabled}
          autoComplete="off"
          maxLength={60}
          placeholder={
            value.length
              ? "Agregar otra: número o nombre"
              : "Escribí el número del salmo o el nombre"
          }
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {expanded && (
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label="Voces sagradas"
            className="absolute inset-x-0 top-full z-10 m-0 mt-1 grid max-h-72 list-none overflow-auto rounded-field border border-line-strong bg-surface p-1 shadow-lift"
          >
            {found.map((option, n) => (
              <li
                key={option.id}
                id={`${id}-${n}`}
                role="option"
                aria-selected={n === active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(option);
                }}
                onMouseEnter={() => setActive(n)}
                className="flex min-h-control cursor-pointer items-center justify-between gap-3 rounded-control px-3 text-ink aria-selected:bg-accent-soft"
              >
                <span>{option.name}</span>
                {!option.published && (
                  <small className="text-warn-ink">Borrador</small>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
