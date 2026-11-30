import { headers } from "next/headers";
import Image from "next/image";
import { handoffPath, PROFILE_PATH } from "@/platform/accounts";
import { currentAccount } from "@/platform/accounts/server";
import { listSites } from "@/platform/sites/server";
import { siteAddress } from "./site-address";

// The start page of the panel's host: the active sites, each with its image and a link (docs/ROADMAP.md, C4). Inactive sites stay out, as on
// their own hosts, and so do those in `notListed`. Locally (panel.localhost) the links go to each site's .localhost host on the same port, so the
// apps can be seen while working. Signed in, the corner shows the person's initial (their profile) instead of «Ingresar», and the apps open
// through the handoff, so the person arrives signed in.
export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "Nuestras apps | BetaOmega" } };

/** Sites that stay out of this page by the owner's decision (2026-11-30), though they are active on their own hosts. */
const notListed = new Set(["nekurel", "purificacion"]);

/**
 * Each app's poster, in high resolution: the panel's icons are 64 px and blurred when stretched to a card. All are vertical, shown at 3:4;
 * `position` keeps each poster's title inside that frame (Fropexio's sits at the very top, Yakuchil's 9:16 one is centred a little high).
 * An app without a poster falls back to its panel icon, then to its initial.
 */
const posters: Record<string, { src: string; position: string }> = {
  comidasdelcielo: { src: "/yodhkum.jpeg", position: "50% 50%" },
  fropexio: { src: "/fropexio.jpeg", position: "50% 0%" },
  katawmgil: { src: "/zakiel-logo.jpeg", position: "50% 50%" },
  yakuchil: { src: "/yakuchil-logo.jpeg", position: "50% 30%" },
};

type App = { id: string; name: string; href: string; host: string; image?: string; position: string };

export default async function AppsPage() {
  const [sites, requestHeaders, account] = await Promise.all([listSites(), headers(), currentAccount()]);
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const apps: App[] = sites.filter(site => !notListed.has(site.id)).map(site => {
    const address = siteAddress(site, requestHost);
    const poster = posters[site.id];
    return {
      id: site.id, name: site.name, image: poster?.src ?? site.panelIcon, position: poster?.position ?? "50% 50%",
      host: address.host, href: account ? handoffPath(address.href) : address.href,
    };
  });

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-10 px-5 py-10 sm:px-8 sm:py-14">
      <header className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 font-semibold tracking-tight">
          <Image src="/betayomega-icon-192.png" alt="" width={28} height={28} className="rounded-field" />
          BetaOmega
        </p>
        {account ? (
          <a href={PROFILE_PATH} aria-label={`Tu perfil (${account.name || account.email})`} title="Tu perfil"
            className="grid size-11 place-items-center rounded-full bg-accent-soft text-lg font-semibold text-accent-text ring-1 ring-line transition-shadow duration-150 hover:ring-2 hover:ring-accent">
            <span aria-hidden="true">{(account.name || account.email).charAt(0).toUpperCase()}</span>
          </a>
        ) : (
          <a href="/ingresar" className="flex min-h-control items-center rounded-control border border-line-strong bg-surface px-4 font-medium hover:bg-sunken">
            Ingresar
          </a>
        )}
      </header>

      <section aria-labelledby="apps-title" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 id="apps-title" className="font-display text-3xl font-semibold text-balance">Nuestras apps</h1>
          <p className="max-w-prose text-muted">Todas usan la misma cuenta: entrás una vez y te reconocen en todas.</p>
        </div>

        {apps.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-6 text-muted">Todavía no hay apps publicadas.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
            {apps.map((app, n) => (
              <li key={app.id}>
                {/* A linked card lifts 2px and its poster zooms a little inside its frame; under reduced motion it only changes its shadow. */}
                <a href={app.href} className="group flex flex-col gap-3 transition-transform duration-200 ease-standard hover:-translate-y-0.5 motion-reduce:hover:translate-y-0">
                  <span className="relative grid aspect-[3/4] place-items-center overflow-hidden rounded-card bg-sunken shadow-card ring-1 ring-line transition-shadow duration-200 group-hover:shadow-lift">
                    {app.image ? (
                      <Image
                        src={app.image} alt="" fill priority={n < 4}
                        sizes="(min-width: 1024px) 240px, 46vw"
                        style={{ objectPosition: app.position }}
                        className="object-cover transition-transform duration-500 ease-standard group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                      />
                    ) : (
                      <span aria-hidden="true" className="font-display text-5xl font-semibold text-muted">{app.name.charAt(0)}</span>
                    )}
                  </span>
                  <span className="flex flex-col gap-0.5 px-0.5">
                    <span className="font-semibold">{app.name}</span>
                    <span className="truncate text-sm text-muted">{app.host}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
