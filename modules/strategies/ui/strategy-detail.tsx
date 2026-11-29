import { ArrowLeft, ArrowUpRight, Share2 } from "lucide-react";
import Link from "next/link";
import { ShareButton } from "@/shared/ui/share-button";
import { strategiesPath, type Solution, type Strategy } from "../domain/strategy";
import { PictureSlider } from "./picture-slider";
import { SeverityBadge } from "./severity-badge";
import { StrategyVotes } from "./strategy-votes";

/**
 * The page of one strategy: both pictures (side by side, or a slide on a phone), its severity, description and examples, and last its
 * solution: the text, then the voces sagradas that solve it, on their own site. Both are optional and only published voices are linked; with
 * neither, the closing block is left out. Before it, the readers' votes (`StrategyVotes`); beside the severity, the button to share the page.
 */
export function StrategyDetail({ siteId, strategy, solutions, solutionSite }: {
  siteId: string; strategy: Strategy; solutions: Solution[]; solutionSite: { name: string; url: string } | null;
}) {
  const paragraphs = strategy.description.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const solutionParagraphs = strategy.solutionText.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const links = solutionSite ? solutions : [];
  return <article className="mx-auto grid w-full max-w-5xl gap-10 px-4 pt-6 pb-16 sm:px-6">
    <Link href={strategiesPath} className="inline-flex items-center gap-1.5 justify-self-start font-semibold text-muted underline underline-offset-4 hover:text-ink">
      <ArrowLeft size={18} aria-hidden="true" />Todos los enemigos
    </Link>
    <header className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SeverityBadge severity={strategy.severity} />
        <ShareButton path={`/${strategy.slug}`} title={strategy.name}
          className="inline-flex min-h-control items-center gap-2 border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken">
          <Share2 size={18} aria-hidden="true" />Compartir
        </ShareButton>
      </div>
      <h1 className="m-0 font-display text-5xl/none font-bold text-balance text-ink sm:text-7xl/none">{strategy.name}</h1>
    </header>
    <PictureSlider pictures={[strategy.cover, strategy.hover].filter((src): src is string => Boolean(src))} />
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
      <StrategyVotes siteId={siteId} strategyId={strategy.id} />
      {(solutionParagraphs.length > 0 || links.length > 0) && <section className="grid gap-4 border border-line bg-surface p-6 text-ink sm:p-8" aria-labelledby="strategy-solution">
        <h2 id="strategy-solution" className="m-0 text-sm font-bold tracking-widest uppercase opacity-80">Solución</h2>
        {solutionParagraphs.map(text => <p key={text} className="m-0 text-lg/relaxed whitespace-pre-line text-ink">{text}</p>)}
        {solutionSite && links.length > 0 && <div className="grid gap-3">
          <p className="m-0 text-muted">{links.length === 1 ? "Salmo" : "Salmos"} en {solutionSite.name}.</p>
          <ul className="m-0 grid list-none gap-3 p-0">
            {links.map(solution => <li key={solution.id}>
              <a href={`${solutionSite.url}/${solution.slug}`} className="inline-flex min-h-control items-center gap-2 bg-accent px-5 font-semibold text-accent-ink no-underline hover:bg-accent-hover">
                {solution.name}<ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </li>)}
          </ul>
        </div>}
      </section>}
    </div>
  </article>;
}
