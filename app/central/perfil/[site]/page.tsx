import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { voteKinds } from "@/modules/strategies";
import { handoffPath, PROFILE_PATH, profileSitePath, SIGN_IN_PATH } from "@/platform/accounts";
import { currentAccount } from "@/platform/accounts/server";
import { accountSites, type StrategySite } from "../../account-sites";
import { solidButton } from "../../buttons";
import { nudgeBack, nudgeOut } from "../../motion";
import { TopBar } from "../../top-bar";

// What a person did on one app, under their profile (docs/ROADMAP.md, C4): /perfil/<site id>. Today the strategy sites: the enemigos
// estratégicos they voted, apart by vote («Me identifiqué», «Identifiqué»), each with the solution that fits it. A site that keeps nothing of
// the account is not found. Links to the site go through the handoff, so the person arrives there signed in.
export const dynamic = "force-dynamic";
export const metadata = { title: "Tu perfil", robots: { index: false, follow: false } };

/** What each group of votes means, beside its title. */
const groupHints = { self: "Enemigos que reconociste en vos", other: "Enemigos que reconociste en otras personas" } as const;

export default async function ProfileSitePage({ params }: { params: Promise<{ site: string }> }) {
  const { site: siteId } = await params;
  const account = await currentAccount();
  if (!account) redirect(`${SIGN_IN_PATH}?${new URLSearchParams({ volver: profileSitePath(siteId) })}`);
  const requestHeaders = await headers();
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const [site] = await accountSites(account, requestHost, siteId);
  if (!site) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-5 py-10 sm:px-8">
      <TopBar account={account} />

      <a href={PROFILE_PATH} className="group inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted transition-colors duration-150 hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" className={nudgeBack} />Tu perfil
      </a>

      <StrategyVotes site={site} />
    </main>
  );
}

function StrategyVotes({ site }: { site: StrategySite }) {
  const enemies = handoffPath(`${site.href}/enemigos`);
  return (
    <section aria-labelledby="votes-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <p className="text-sm font-medium text-muted">{site.name}</p>
          <h1 id="votes-title" className="font-display text-3xl font-normal tracking-tight text-balance">Tus enemigos estratégicos</h1>
        </div>
        <a href={enemies} className="group inline-flex items-center gap-1 text-sm font-medium text-accent-text transition-colors duration-150 hover:text-ink">
          Ir a {site.name}<ArrowUpRight size={14} aria-hidden="true" className={nudgeOut} />
        </a>
      </div>

      {site.votes === null ? (
        <p className="rounded-card border border-line bg-surface p-5 text-muted">No pudimos leer tus votos. Probá de nuevo en un rato.</p>
      ) : site.votes.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-5">
          <p className="text-muted">Todavía no votaste ninguna estrategia. En cada una podés marcar «Me identifiqué» o «Identifiqué», y acá vas a ver la solución que te corresponde.</p>
          <a href={enemies} className={solidButton}>Ver las estrategias</a>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {voteKinds.map(kind => {
            const votes = site.votes!.filter(vote => vote.kind === kind.id);
            return (
              <div key={kind.id} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                  <h2 className="font-semibold">
                    {kind.label} <span className="font-normal text-muted tabular-nums">({votes.length})</span>
                  </h2>
                  <p className="text-sm text-muted">{groupHints[kind.id]}</p>
                </div>
                {votes.length === 0 ? (
                  <p className="text-sm text-muted">Todavía ninguno.</p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {votes.map(vote => (
                      <li key={vote.strategy.id} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5">
                        <a href={handoffPath(`${site.href}/${vote.strategy.slug}`)} className="self-start text-lg font-semibold transition-colors duration-150 hover:text-accent-text">{vote.strategy.name}</a>
                        {vote.solution ? (
                          <div className="flex flex-col gap-1.5">
                            <h3 className="text-sm font-semibold text-muted">{vote.solution.heading}</h3>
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
  );
}
