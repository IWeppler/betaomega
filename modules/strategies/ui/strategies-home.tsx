import type { StrategyCardData } from "./strategy-card";
import { StrategyBrowser } from "./strategy-browser";

/** The home page: what the site is about, then every published strategy. */
export function StrategiesHome({ siteName, strategies }: { siteName: string; strategies: StrategyCardData[] }) {
  return <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-16 sm:px-6">
    <header className="grid max-w-3xl gap-3">
      <h1 className="m-0 font-display text-5xl/none font-bold text-balance text-ink sm:text-7xl/none">{siteName}</h1>
      <p className="m-0 text-xl text-muted">Guía de solución para los enemigos estratégicos de la vida cotidiana.</p>
      {strategies.length > 0 && <p className="m-0 text-sm font-semibold text-ink tabular-nums">{strategies.length === 1 ? "1 enemigo estratégico" : `${strategies.length} enemigos estratégicos`}</p>}
    </header>
    {strategies.length
      ? <StrategyBrowser strategies={strategies} />
      : <p className="m-0 text-muted">Todavía no hay enemigos publicados.</p>}
  </div>;
}
