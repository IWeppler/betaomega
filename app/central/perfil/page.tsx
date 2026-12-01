import { ArrowLeft, ChevronRight } from "lucide-react";
import { headers } from "next/headers";
import Image from "next/image";
import { redirect } from "next/navigation";
import { voteTally } from "@/modules/strategies";
import { PROFILE_PATH, profileSitePath, SIGN_IN_PATH } from "@/platform/accounts";
import { currentAccount } from "@/platform/accounts/server";
import { accountSites, type AccountSite } from "../account-sites";
import { Avatar } from "../avatar";
import { solidButton } from "../buttons";
import { nudgeArrow, nudgeBack, photoFrame, zoomPhoto } from "../motion";
import { posters } from "../posters";
import { TopBar } from "../top-bar";

// A visitor's profile on the panel's host (docs/ROADMAP.md, C4): their account («Salir» is in the top bar) and a summary card for each app where they did something, which
// leads to that app's page (/perfil/<site>). Only the apps with something show, so the page stays short as apps are added; an app that could not
// be read shows too, saying so on its page.
export const dynamic = "force-dynamic";
export const metadata = { title: "Tu perfil", robots: { index: false, follow: false } };

/** What a card says of an app: today, the strategy sites' votes. Null when there is nothing of the person there. */
function summaryOf(site: AccountSite): string | null {
  if (site.votes === null) return "No pudimos leer tus votos. Entrá para reintentar.";
  const { self, other, total } = voteTally(site.votes);
  if (total === 0) return null;
  return `${total} ${total === 1 ? "enemigo estratégico" : "enemigos estratégicos"} · ${self} Me identifiqué · ${other} Identifiqué`;
}

export default async function ProfilePage() {
  const account = await currentAccount();
  if (!account) redirect(`${SIGN_IN_PATH}?${new URLSearchParams({ volver: PROFILE_PATH })}`);
  const requestHeaders = await headers();
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const cards = (await accountSites(account, requestHost)).flatMap(site => {
    const summary = summaryOf(site);
    return summary ? [{ ...site, summary }] : [];
  });

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-5 py-10 sm:px-8">
      <TopBar account={account} onProfile />

      <a href="/" className="group inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted transition-colors duration-150 hover:text-ink">
        <ArrowLeft size={16} aria-hidden="true" className={nudgeBack} />Inicio
      </a>

      <header className="flex flex-wrap items-center gap-4">
        <Avatar account={account} size={64} />
        <div className="grid min-w-0 flex-1">
          <h1 className="truncate font-display text-3xl font-normal tracking-tight">{account.name || "Tu perfil"}</h1>
          <p className="truncate text-muted">{account.email}</p>
        </div>
      </header>

      <section aria-labelledby="apps-title" className="flex flex-col gap-4">
        <h2 id="apps-title" className="font-display text-xl font-semibold">Tus apps</h2>
        {cards.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-5">
            <p className="text-muted">Todavía no hay nada tuyo en nuestras apps. Cuando votes enemigos estratégicos en Katawmgil, los vas a ver acá.</p>
            <a href="/" className={solidButton}>
              Ver las apps
            </a>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {cards.map(card => {
              const poster = posters[card.id];
              return (
                <li key={card.id}>
                  <a href={profileSitePath(card.id)}
                    className="group flex items-center gap-4 rounded-card border border-line bg-surface p-3 pr-4 shadow-card">
                    <span className={`${photoFrame} grid aspect-[3/4] w-14 shrink-0 place-items-center rounded-field bg-sunken ring-1 ring-line`}>
                      {poster ? (
                        <Image src={poster.src} alt="" fill sizes="56px" style={{ objectPosition: poster.position }} className={`object-cover ${zoomPhoto}`} />
                      ) : (
                        <span aria-hidden="true" className="font-display text-xl font-semibold text-muted">{card.name.charAt(0)}</span>
                      )}
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="font-semibold">{card.name}</span>
                      <span className="text-sm text-muted">{card.summary}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" className={`shrink-0 text-muted group-hover:text-ink ${nudgeArrow}`} />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="mt-auto flex items-center gap-2 pt-4 text-sm text-muted">
        <Image src="/betayomega-icon-192.png" alt="" width={20} height={20} className="rounded-field" />
        Una sola cuenta para todas nuestras apps.
      </footer>
    </main>
  );
}
