import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Solution, Strategy } from "../domain/strategy";
import { SeverityBadge } from "./severity-badge";

/**
 * The page of one strategy: both pictures side by side, its severity, description and examples, and last the voces sagradas that solve it,
 * on their own site. Only published ones are linked; without any, the closing block is left out instead of linking nowhere.
 */
export function StrategyDetail({ strategy, solutions, solutionSite }: {
  strategy: Strategy; solutions: Solution[]; solutionSite: { name: string; url: string } | null;
}) {
  const paragraphs = strategy.description.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  return <article className="mx-auto grid max-w-5xl gap-10 px-4 pt-6 pb-16 sm:px-6">
    <Link href="/" className="inline-flex items-center gap-1.5 justify-self-start font-semibold text-muted underline underline-offset-4 hover:text-ink">
      <ArrowLeft size={18} aria-hidden="true" />Todas las estrategias
    </Link>
    <header className="grid gap-4">
      <SeverityBadge severity={strategy.severity} className="justify-self-start" />
      <h1 className="m-0 font-display text-5xl/none font-bold text-balance text-ink sm:text-7xl/none">{strategy.name}</h1>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      {[strategy.cover, strategy.hover].filter((src): src is string => Boolean(src)).map((src, n) => <span key={src} className="relative block aspect-4/5 overflow-hidden rounded-card bg-sunken">
        <Image src={src} alt="" fill sizes="(max-width: 640px) 100vw, 500px" unoptimized priority={n === 0} className="object-cover" />
      </span>)}
    </div>
    <div className="grid max-w-3xl gap-10">
      <section className="grid gap-4" aria-labelledby="strategy-description">
        <h2 id="strategy-description" className="m-0 font-display text-3xl font-bold text-ink">Descripción</h2>
        {paragraphs.map(text => <p key={text} className="m-0 text-lg/relaxed whitespace-pre-line text-ink">{text}</p>)}
      </section>
      {strategy.examples.length > 0 && <section className="grid gap-4" aria-labelledby="strategy-examples">
        <h2 id="strategy-examples" className="m-0 font-display text-3xl font-bold text-ink">Ejemplos</h2>
        <ol className="m-0 grid list-none gap-3 p-0">
          {strategy.examples.map((example, n) => <li key={example} className="grid grid-cols-[2rem_1fr] gap-3 rounded-card border border-line bg-surface p-4">
            <span className="font-display text-xl font-bold text-accent-text tabular-nums" aria-hidden="true">{n + 1}</span>
            <p className="m-0 text-lg/relaxed whitespace-pre-line text-ink">{example}</p>
          </li>)}
        </ol>
      </section>}
      {solutions.length > 0 && solutionSite && <section className="grid gap-4 rounded-card bg-ink p-6 text-bg sm:p-8" aria-labelledby="strategy-solution">
        <h2 id="strategy-solution" className="m-0 text-sm font-bold tracking-widest uppercase opacity-80">{solutions.length === 1 ? "La solución" : "Las soluciones"}</h2>
        <p className="m-0 opacity-80">{solutions.length === 1 ? "Una voz sagrada" : "Voces sagradas"} de {solutionSite.name}.</p>
        <ul className="m-0 grid list-none gap-3 p-0">
          {solutions.map(solution => <li key={solution.id}>
            <a href={`${solutionSite.url}/${solution.slug}`} className="inline-flex min-h-control items-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-ink no-underline hover:bg-accent-hover">
              {solution.name}<ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </li>)}
        </ul>
      </section>}
    </div>
  </article>;
}
