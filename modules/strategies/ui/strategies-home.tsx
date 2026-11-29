import type { StrategyCardData } from "./strategy-card";
import { GlitchTitle } from "./glitch-title";
import { StrategyBrowser } from "./strategy-browser";

/** The page with every published strategy (`strategiesPath`): the title, the count and the search over the cards. */
export function StrategiesHome({
  siteName,
  strategies,
}: {
  siteName: string;
  strategies: StrategyCardData[];
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
      {/* On a phone the header fills most of the screen, so the first card starts below the middle band where its portal opens. */}
      <header className="grid min-h-[65svh] content-center justify-items-center gap-3 text-center sm:min-h-0">
        <GlitchTitle
          words={[siteName, "Enemigos estratégicos"]}
          className="m-0 w-full font-display text-[clamp(1.75rem,8vw,5.5rem)]/none font-bold whitespace-nowrap text-ink"
        />
        <p className="m-0 max-w-2xl text-xl text-balance text-muted">
          Si usted conociendo como actuan estas estrategias algoritmicas sigue
          actuando de la misma manera, ya no es mas una victima, es complice del
          mal que le rodea
        </p>
        {strategies.length > 0 && (
          <p className="m-0 text-sm font-semibold text-ink tabular-nums">
            {strategies.length === 1
              ? "1 enemigo estratégico"
              : `${strategies.length} enemigos estratégicos`}
          </p>
        )}
      </header>
      {strategies.length ? (
        <StrategyBrowser strategies={strategies} />
      ) : (
        <p className="m-0 text-muted">Todavía no hay enemigos publicados.</p>
      )}
    </div>
  );
}
