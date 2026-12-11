import Link from "next/link";
import { ArrowUpRight, AudioLines } from "lucide-react";
import { frequencyCount } from "../domain/conversion";

export function FrequencySummary({ siteId }: { siteId: string }) {
  return (
    <section className="grid max-w-lg gap-3 rounded-card border border-line bg-surface p-6">
      <AudioLines size={24} className="text-accent-text" aria-hidden="true" />
      <h1 className="m-0 text-2xl font-semibold">Conversor de frecuencias</h1>
      <p className="m-0 text-muted">{frequencyCount} frecuencias disponibles para convertir porcentajes.</p>
      <Link href={`/vista-previa/${siteId}`} className="mt-2 inline-flex min-h-control w-fit items-center gap-2 rounded-control px-2 font-semibold text-accent-text hover:bg-accent-soft">
        Abrir conversor <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
