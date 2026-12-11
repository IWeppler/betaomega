"use client";

import { ArrowLeftRight, ArrowUpDown } from "lucide-react";
import { useState } from "react";
import { convertPercentage, etherFrequency, frequencies, frequencyLabel } from "../domain/conversion";
import { FrequencyPicker } from "./frequency-picker";

const decimal = new Intl.NumberFormat("es-AR", { maximumSignificantDigits: 7 });
const scientific = new Intl.NumberFormat("es-AR", { notation: "scientific", maximumFractionDigits: 4 });

export function FrequencyConverter() {
  const [origin, setOrigin] = useState(frequencies[etherFrequency - 1]);
  const [destination, setDestination] = useState(frequencies[etherFrequency]);
  const [amount, setAmount] = useState("100");
  const result = convertPercentage(amount, origin, destination);
  const invalid = result === null && amount.trim() !== "";
  const [formatted, exponent] = result === null
    ? ["—"]
    : result >= 1e7 || (result > 0 && result < 0.0001)
      ? scientific.format(result).split("E")
      : [decimal.format(result)];

  return (
    <div className="grid overflow-hidden rounded-card border border-line bg-surface shadow-card md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="grid content-center gap-7 p-5 sm:p-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <FrequencyPicker label="Origen" value={origin} onChange={setOrigin} className="col-start-1 row-start-1" />
          <button
            type="button"
            aria-label="Intercambiar frecuencias"
            onClick={() => {
              setOrigin(destination);
              setDestination(origin);
            }}
            className="col-start-2 row-span-2 row-start-1 grid size-12 place-items-center self-center rounded-field border border-line bg-sunken text-accent-text transition-colors hover:bg-accent-soft active:bg-accent-wash sm:row-span-1 sm:self-end"
          >
            <ArrowLeftRight size={19} className="hidden sm:block" aria-hidden="true" />
            <ArrowUpDown size={19} className="sm:hidden" aria-hidden="true" />
          </button>
          <FrequencyPicker label="Destino" value={destination} onChange={setDestination} className="col-start-1 row-start-2 sm:col-start-3 sm:row-start-1" />
        </div>
        <div className="border-t border-line pt-5">
          <label htmlFor="frequency-amount" className="block text-sm font-medium text-muted">Porcentaje de origen</label>
          <div className="mt-2 flex max-w-72 items-center rounded-field border border-line-strong bg-surface focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/35">
            <input
              id="frequency-amount"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              aria-invalid={invalid}
              aria-describedby={invalid ? "frequency-amount-error" : undefined}
              onChange={event => setAmount(event.target.value)}
              className="h-14 w-full rounded-field bg-transparent px-3.5 text-3xl font-medium tracking-tight tabular-nums outline-none"
            />
            <span className="pr-4 text-lg text-muted" aria-hidden="true">%</span>
          </div>
          {invalid && <p id="frequency-amount-error" className="mt-2 mb-0 text-sm text-danger">Ingresá un número positivo o cero.</p>}
        </div>
      </div>
      <section aria-labelledby="frequency-result" className="flex min-h-52 min-w-0 flex-col justify-between gap-6 bg-night p-5 text-night-ink sm:p-8 md:min-h-76">
        <h2 id="frequency-result" className="m-0 text-sm font-medium text-night-muted">Porcentaje equivalente</h2>
        <output htmlFor="frequency-amount" aria-live="polite" aria-atomic="true" className="grid min-w-0 gap-5">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-5xl leading-none font-medium tracking-[-0.075em] break-all tabular-nums sm:text-6xl lg:text-7xl">{formatted}</span>
            {exponent !== undefined && (
              <span className="text-xl font-medium whitespace-nowrap tabular-nums sm:text-2xl">
                <span className="sr-only"> por diez elevado a {exponent}</span>
                <span aria-hidden="true">× 10<sup>{exponent}</sup></span>
              </span>
            )}
            {result !== null && <span className="text-3xl leading-none font-medium text-brand-highlight sm:text-4xl">%</span>}
          </span>
          <span className="block border-t border-night-muted/25 pt-4 text-sm wrap-anywhere text-night-muted">En {frequencyLabel(destination)}</span>
        </output>
      </section>
    </div>
  );
}
