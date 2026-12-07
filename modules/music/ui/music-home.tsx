import { LogoMark } from "./logo-mark";

/** The provisional home page, until the songs and the player exist (phase M1, steps 2 and 3). */
export function MusicHome({ siteName }: { siteName: string }) {
  return <section className="mx-auto grid w-full max-w-3xl justify-items-center gap-5 px-4 py-24 text-center sm:py-32">
    <LogoMark className="size-20" />
    <h1 className="m-0 font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">Estamos preparando la música</h1>
    <p className="m-0 max-w-xl text-lg text-muted">Muy pronto vas a poder escuchar acá las canciones de {siteName}: himnos, traducciones y más, con su letra.</p>
  </section>;
}
