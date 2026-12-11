import { AudioLines } from "lucide-react";
import Image from "next/image";
import { Geist } from "next/font/google";
import { frequencyCount } from "../domain/conversion";
import { FrequencyConverter } from "./converter";

const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-frequencies" });

export function FrequencySite({ siteName, icon, preview = false }: { siteName: string; icon?: string; preview?: boolean }) {
  return (
    <div data-theme="conversor" className={`${geist.variable} min-h-dvh bg-bg font-text text-ink [--font-display:var(--font-frequencies)] [--font-text:var(--font-frequencies)]`}>
      <a href="#conversor" className="sr-only z-10 rounded-field bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Ir al conversor
      </a>
      {preview && <p className="m-0 bg-accent-soft px-4 py-2 text-center text-sm text-accent-text">Vista previa del panel</p>}
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            {icon ? <Image src={icon} alt="" width={36} height={36} /> : <span className="grid size-9 place-items-center rounded-xl bg-accent text-accent-ink">
              <AudioLines size={21} strokeWidth={1.75} aria-hidden="true" />
            </span>}
            <span className="text-base font-semibold tracking-tight">{siteName}</span>
          </div>
          <span className="text-xs font-medium text-muted sm:text-sm">{frequencyCount} frecuencias</span>
        </div>
      </header>
      <main id="conversor" tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-10 pb-12 sm:px-8 sm:pt-20">
        <div data-enter className="mb-7 sm:mb-10 motion-safe:animate-rise">
          <h1 className="m-0 max-w-[16ch] text-4xl leading-[1.03] font-semibold tracking-[-0.067em] text-balance sm:max-w-none sm:text-6xl">
            Conversor de frecuencias
          </h1>
          <p className="mt-4 mb-0 text-base text-muted sm:text-lg">Convertí un porcentaje de una frecuencia a otra.</p>
        </div>
        <FrequencyConverter />
      </main>
    </div>
  );
}
