import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { strategiesPath } from "../domain/strategy";
import { GlitchTitle } from "./glitch-title";

/**
 * The home page: the title, what the site is about and the way in, over the backdrop. It grows to fill what the footer leaves of the
 * screen and no more, so the page never scrolls. The strategies themselves are on `strategiesPath`.
 */
export function StrategiesLanding({ siteName }: { siteName: string }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl grow content-center justify-items-center gap-6 px-4 py-10 text-center sm:px-6">
      <GlitchTitle
        words={[siteName, "Enemigos estratégicos"]}
        className="m-0 w-full font-display text-[clamp(1.75rem,8vw,5.5rem)]/none font-bold whitespace-nowrap text-ink"
      />
      <p className="m-0 max-w-2xl text-xl text-balance text-muted">
        Si usted conociendo como actuan estas estrategias algoritmicas sigue
        actuando de la misma manera, ya no es mas una victima, es complice del
        mal que le rodea
      </p>
      <Link
        href={strategiesPath}
        className="mt-4 inline-flex min-h-14 items-center gap-2 bg-accent px-8 text-lg font-semibold text-accent-ink no-underline transition-colors duration-150 hover:bg-accent-hover"
      >
        Ingresar
        <ArrowRight size={20} aria-hidden="true" />
      </Link>
    </div>
  );
}
