import { strategiesPath } from "../domain/strategy";
import { AgeGate } from "./age-gate";
import { GlitchTitle } from "./glitch-title";

/**
 * The home page: the title, what the site is about and the way in (after confirming the visitor is over 21), over the backdrop. It grows to fill what the footer leaves of the
 * screen and no more, so the page never scrolls. The strategies themselves are on `strategiesPath`.
 */
export function StrategiesLanding({ siteName }: { siteName: string }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl grow content-center justify-items-center gap-6 px-4 py-10 text-center sm:px-6">
      <GlitchTitle
        words={[siteName, "Enemigos estratégicos"]}
        className="m-0 w-full font-display text-[clamp(1.75rem,8vw,5.5rem)]/none font-bold whitespace-nowrap text-ink"
      />
      <p className="m-0 max-w-2xl text-2xl text-balance text-muted">
        «Si usted conociendo como actuan estas estrategias algoritmicas sigue
        actuando de la misma manera, ya no es mas una victima, es complice del
        mal que le rodea»
      </p>
      <AgeGate href={strategiesPath} />
    </div>
  );
}
