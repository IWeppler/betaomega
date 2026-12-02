import Link from "next/link";
import { faqPath } from "../domain/strategy";
import type { StrategyCardData } from "./strategy-card";
import { GlitchTitle } from "./glitch-title";
import { MyVoteCount } from "./my-vote-count";
import { ProfileLink } from "./profile-link";
import { StrategyBrowser } from "./strategy-browser";

const headerLink =
  "inline-flex min-h-11 items-center text-sm font-semibold tracking-widest text-ink uppercase underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-accent-text hover:decoration-current";

/** The page with every published strategy (`strategiesPath`): the title, the link to the frequent questions and the search over the cards. */
export function StrategiesHome({
  siteId,
  siteName,
  strategies,
}: {
  siteId: string;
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
        {/* The count is already on the filters («Todas 39»): this place leads to the questions instead. */}
        <nav aria-label={`Más de ${siteName}`} className="flex flex-wrap justify-center gap-x-8">
          <Link href={faqPath} className={headerLink}>Preguntas frecuentes</Link>
          <ProfileLink className={headerLink} />
        </nav>
        <MyVoteCount siteId={siteId} />
      </header>
      {strategies.length ? (
        <StrategyBrowser strategies={strategies} />
      ) : (
        <p className="m-0 text-muted">Todavía no hay enemigos publicados.</p>
      )}
    </div>
  );
}
