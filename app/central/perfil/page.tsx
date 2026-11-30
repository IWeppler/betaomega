import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { headers } from "next/headers";
import Image from "next/image";
import { redirect } from "next/navigation";
import { profileVotes, voteKinds, type ProfileVote } from "@/modules/strategies";
import { publicStrategies, votesOfAccount } from "@/modules/strategies/server";
import { handoffPath, PROFILE_PATH, SIGN_IN_PATH } from "@/platform/accounts";
import { currentAccount } from "@/platform/accounts/server";
import { listSites } from "@/platform/sites/server";
import { siteAddress } from "../site-address";

// A visitor's profile on the panel's host (docs/ROADMAP.md, C2): their account and, for each strategy site, the strategies they voted, apart by
// vote («Me identifiqué», «Identifiqué»), each with the solution that fits it. Links to a site go through the handoff, so the person arrives there signed in.
export const dynamic = "force-dynamic";
export const metadata = { title: "Tu perfil", robots: { index: false, follow: false } };

/** What each group of votes means, beside its title. */
const groupHints = { self: "Enemigos que reconociste en vos", other: "Enemigos que reconociste en otras personas" } as const;

type SiteVotes = { id: string; name: string; href: string; votes: ProfileVote[] | null };

export default async function ProfilePage() {
  const account = await currentAccount();
  if (!account) redirect(`${SIGN_IN_PATH}?${new URLSearchParams({ volver: PROFILE_PATH })}`);
  const [sites, requestHeaders] = await Promise.all([listSites(), headers()]);
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";

  const strategySites: SiteVotes[] = await Promise.all(sites.filter(site => site.kind === "estrategias" && site.strategies).map(async site => {
    const { href } = siteAddress(site, requestHost);
    try {
      const [votes, data] = await Promise.all([votesOfAccount(site.id, account.id), publicStrategies(site.id, site.strategies!.solutionSite)]);
      return { id: site.id, name: site.name, href, votes: profileVotes(votes, data.strategies) };
    } catch (error) {
      // The profile still opens: that site's block says it could not be read.
      console.error("[profile] votes read failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
      return { id: site.id, name: site.name, href, votes: null };
    }
  }));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-5 py-10 sm:px-8">
      <a href="/" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" />Todas las apps
      </a>

      <header className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-accent-soft text-2xl font-semibold text-accent-text">
          {(account.name || account.email).charAt(0).toUpperCase()}
        </span>
        <div className="grid min-w-0 flex-1">
          <h1 className="truncate font-display text-3xl font-normal tracking-tight">{account.name || "Tu perfil"}</h1>
          <p className="truncate text-muted">{account.email}</p>
        </div>
        <form action="/api/cuenta/salir" method="post">
          <button type="submit" className="min-h-control rounded-control border border-line bg-bg px-4 text-sm font-medium shadow-card hover:bg-sunken">
            Salir
          </button>
        </form>
      </header>

      {strategySites.map(site => (
        <section key={site.id} aria-labelledby={`votes-${site.id}`} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id={`votes-${site.id}`} className="font-display text-xl font-semibold">Tus votos en {site.name}</h2>
            <a href={handoffPath(`${site.href}/enemigos`)} className="inline-flex items-center gap-1 text-sm font-medium text-accent-text hover:underline">
              Ir a {site.name}<ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          {site.votes === null ? (
            <p className="rounded-card border border-line bg-surface p-5 text-muted">No pudimos leer tus votos. Probá de nuevo en un rato.</p>
          ) : site.votes.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-5">
              <p className="text-muted">Todavía no votaste ninguna estrategia. En cada una podés marcar «Me identifiqué» o «Identifiqué», y acá vas a ver la solución que te corresponde.</p>
              <a href={handoffPath(`${site.href}/enemigos`)} className="inline-flex min-h-control items-center rounded-control bg-accent px-5 text-sm font-medium text-accent-ink shadow-[0_8px_20px_-8px_var(--color-accent)] hover:bg-accent-hover">Ver las estrategias</a>
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {voteKinds.map(kind => {
                const votes = site.votes!.filter(vote => vote.kind === kind.id);
                return (
                  <div key={kind.id} className="flex flex-col gap-3">
                    <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                      <h3 className="font-semibold">
                        {kind.label} <span className="font-normal text-muted tabular-nums">({votes.length})</span>
                      </h3>
                      <p className="text-sm text-muted">{groupHints[kind.id]}</p>
                    </div>
                    {votes.length === 0 ? (
                      <p className="text-sm text-muted">Todavía ninguno.</p>
                    ) : (
                      <ul className="flex flex-col gap-3">
                        {votes.map(vote => (
                          <li key={vote.strategy.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5">
                            <a href={handoffPath(`${site.href}/${vote.strategy.slug}`)} className="self-start text-lg font-semibold hover:underline">{vote.strategy.name}</a>
                            {vote.solution ? (
                              <div className="flex flex-col gap-1.5">
                                <h4 className="text-sm font-semibold text-muted">{vote.solution.heading}</h4>
                                <p className="whitespace-pre-line">{vote.solution.text}</p>
                              </div>
                            ) : (
                              <p className="text-sm text-muted">Esta estrategia todavía no tiene escrita esa solución.</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ))}

      <footer className="mt-auto flex items-center gap-2 pt-4 text-sm text-muted">
        <Image src="/betayomega-icon-192.png" alt="" width={20} height={20} className="rounded-field" />
        Una sola cuenta para todas nuestras apps.
      </footer>
    </main>
  );
}
