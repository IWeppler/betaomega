import { headers } from "next/headers";
import Image from "next/image";
import { handoffPath } from "@/platform/accounts";
import { currentAccount } from "@/platform/accounts/server";
import { listSites } from "@/platform/sites/server";
import { CopyAddress } from "./copy-address";
import { photoFrame, zoomPhoto } from "./motion";
import { posters } from "./posters";
import { siteAddress } from "./site-address";
import { firstNameOf, TopBar } from "./top-bar";

// The start page of the panel's host, the landing of the whole platform: the active sites, each with its image and a link (docs/ROADMAP.md, C4).
// Inactive sites stay out, as on their own hosts, and so do those in `notListed`. Locally (panel.localhost) the links go to each site's
// .localhost host on the same port, so the apps can be seen while working. Signed out, the bar offers «Ingresar» and «Registrarse»; signed in,
// it shows the person's initial (their profile), the title greets them by name and the apps open through the handoff, so they arrive signed in.
// What the person did on each app is on their profile, not here.
export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "Nuestras apps | BetaOmega" } };

/** Sites that stay out of this page by the owner's decision (2026-11-30), though they are active on their own hosts. */
const notListed = new Set(["nekurel", "purificacion"]);

type App = {
  id: string;
  name: string;
  href: string;
  /** The app's own address, without the handoff: what the copy button copies. */
  address: string;
  host: string;
  image?: string;
  position: string;
};

export default async function AppsPage() {
  const [sites, requestHeaders, account] = await Promise.all([
    listSites(),
    headers(),
    currentAccount(),
  ]);
  const requestHost =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const apps: App[] = sites
    .filter((site) => !notListed.has(site.id))
    .map((site) => {
      const address = siteAddress(site, requestHost);
      const poster = posters[site.id];
      return {
        id: site.id,
        name: site.name,
        image: poster?.src ?? site.panelIcon,
        position: poster?.position ?? "50% 50%",
        host: address.host,
        address: address.href,
        href: account ? handoffPath(address.href) : address.href,
      };
    });

  const firstName = account ? firstNameOf(account) : "";
  const greeting = account
    ? `¡Hola${firstName ? `, ${firstName}` : ""}!`
    : "Nuestras apps";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-10 px-5 py-10 sm:px-8 sm:py-14">
      <TopBar account={account} />

      <section aria-labelledby="apps-title" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1
            id="apps-title"
            className="animate-rise font-display text-3xl font-semibold text-balance"
          >
            {greeting}
          </h1>
          {/* The heading enters once on load (rise), and its line follows it 80ms later; the cards stand from the first paint. */}
          <p className="max-w-prose animate-rise text-muted [animation-delay:80ms]">
            {account
              ? ""
              : "Todas usan la misma cuenta: entrás una vez y te reconocen en todas."}
          </p>
        </div>

        {apps.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-6 text-muted">
            Todavía no hay apps publicadas.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4">
            {apps.map((app, n) => (
              <li key={app.id} className="flex flex-col gap-3">
                {/* The card links to the app: on hover or keyboard focus only its poster moves, growing a little inside its frame (motion.ts). */}
                <a href={app.href} className="group flex flex-col gap-3 rounded-card">
                  <span className={`${photoFrame} grid aspect-[3/4] place-items-center rounded-card bg-sunken shadow-card ring-1 ring-line`}>
                    {app.image ? (
                      <Image
                        src={app.image}
                        alt=""
                        fill
                        priority={n < 4}
                        sizes="(min-width: 1024px) 240px, 46vw"
                        style={{ objectPosition: app.position }}
                        className={`object-cover ${zoomPhoto}`}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="font-display text-5xl font-semibold text-muted"
                      >
                        {app.name.charAt(0)}
                      </span>
                    )}
                  </span>
                  <span className="px-0.5 font-semibold">{app.name}</span>
                </a>
                {/* The address sits outside the link, so its copy button is not a button inside a link. */}
                <div className="-mt-2.5 flex items-center gap-1 pl-0.5">
                  <span className="min-w-0 truncate text-sm text-muted">{app.host}</span>
                  <CopyAddress address={app.address} name={app.name} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
