import { ArrowLeft, ArrowRight, ArrowUpRight, Share2 } from "lucide-react";
import Link from "next/link";
import { ShareButton } from "@/shared/ui/share-button";
import { solutionHeadings, strategySpeech } from "../domain/speech";
import { strategiesPath, type Solution, type Strategy } from "../domain/strategy";
import { ListenButton } from "./listen-button";
import { PictureSlider } from "./picture-slider";
import { SeverityBadge } from "./severity-badge";
import { StrategyVotes } from "./strategy-votes";

type Neighbor = Pick<Strategy, "slug" | "name"> | null;

const paragraphsOf = (text: string) => text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);

/** The two texts of the solution, each under its own title (the same ones the voice reads). */
const solutionParts = [
  { key: "solutionText", id: "strategy-solution-self", title: solutionHeadings.solutionText },
  { key: "witnessSolutionText", id: "strategy-solution-witness", title: solutionHeadings.witnessSolutionText },
] as const;

const headerButton = "inline-flex min-h-control items-center gap-2 border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken";

/**
 * The page of one strategy: both pictures (side by side, or a slide on a phone), its severity, description and examples, and last its
 * solution: the text for oneself, the text for when one sees it in someone else, then the voces sagradas that solve it, on their own site.
 * All are optional and only published voices are linked; with none, the closing block is left out. Before it, the readers' votes
 * (`StrategyVotes`); beside the severity, the button to share the page; at the end, the previous and the next strategy in the public order.
 */
export function StrategyDetail({ siteId, strategy, solutions, solutionSite, previous, next }: {
  siteId: string; strategy: Strategy; solutions: Solution[]; solutionSite: { name: string; url: string } | null; previous: Neighbor; next: Neighbor;
}) {
  const paragraphs = paragraphsOf(strategy.description);
  const parts = solutionParts.map(part => ({ ...part, paragraphs: paragraphsOf(strategy[part.key]) })).filter(part => part.paragraphs.length > 0);
  const links = solutionSite ? solutions : [];
  return <article className="mx-auto grid w-full max-w-5xl gap-10 px-4 pt-6 pb-16 sm:px-6">
    <Link href={strategiesPath} className="inline-flex items-center gap-1.5 justify-self-start font-semibold text-muted underline underline-offset-4 hover:text-ink">
      <ArrowLeft size={18} aria-hidden="true" />Todos los enemigos
    </Link>
    <header className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SeverityBadge severity={strategy.severity} />
        <div className="flex flex-wrap items-center gap-2">
          <ListenButton key={strategy.id} pieces={strategySpeech(strategy)} className={headerButton}
            stopClassName="inline-grid size-control place-items-center border border-line-strong bg-surface text-ink transition-colors duration-150 hover:bg-sunken" />
          <ShareButton path={`/${strategy.slug}`} title={strategy.name} className={headerButton}>
            <Share2 size={18} aria-hidden="true" />Compartir
          </ShareButton>
        </div>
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
      {(parts.length > 0 || links.length > 0) && <section className="grid gap-8 border border-line bg-surface p-6 text-ink sm:p-8" aria-labelledby="strategy-solution">
        <h2 id="strategy-solution" className="m-0 text-sm font-bold tracking-widest uppercase opacity-80">Solución</h2>
        {parts.map(part => <div key={part.id} className="grid gap-4">
          <h3 id={part.id} className="m-0 font-display text-2xl font-bold text-balance text-ink">{part.title}</h3>
          {part.paragraphs.map(text => <p key={text} className="m-0 text-lg/relaxed whitespace-pre-line text-ink">{text}</p>)}
        </div>)}
        {solutionSite && links.length > 0 && <div className="grid gap-3">
          <p className="m-0 text-muted">{links.length === 1 ? "Salmo" : "Salmos"} en {solutionSite.name}.</p>
          <ul className="m-0 grid list-none gap-3 p-0">
            {links.map(solution => <li key={solution.id}>
              <a href={`${solutionSite.url}/${solution.slug}`} target="_blank" rel="noreferrer" className="inline-flex min-h-control items-center gap-2 bg-accent px-5 font-semibold text-accent-ink no-underline hover:bg-accent-hover">
                {solution.name}<ArrowUpRight size={18} aria-hidden="true" />
              </a>
            </li>)}
          </ul>
        </div>}
      </section>}
    </div>
    {(previous || next) && <nav aria-label="Otras estrategias" className="grid gap-3 border-t border-line pt-8 sm:grid-cols-2">
      {previous && <NeighborLink neighbor={previous} direction="previous" />}
      {next && <NeighborLink neighbor={next} direction="next" />}
    </nav>}
  </article>;
}

/** A button to the previous or the next strategy, with its name so the reader knows where it leads. The next one always sits on the right. */
function NeighborLink({ neighbor, direction }: { neighbor: NonNullable<Neighbor>; direction: "previous" | "next" }) {
  const isNext = direction === "next";
  return <Link href={`/${neighbor.slug}`} rel={isNext ? "next" : "prev"}
    className={`flex min-h-control items-center gap-3 border border-line-strong bg-surface px-4 py-3 text-ink no-underline transition-colors duration-150 hover:bg-sunken ${isNext ? "justify-end text-right sm:col-start-2" : ""}`}>
    {!isNext && <ArrowLeft size={20} aria-hidden="true" className="shrink-0" />}
    <span className="grid gap-0.5">
      <span className="text-sm text-muted">{isNext ? "Siguiente" : "Anterior"}</span>
      <span className="font-semibold">{neighbor.name}</span>
    </span>
    {isNext && <ArrowRight size={20} aria-hidden="true" className="shrink-0" />}
  </Link>;
}
