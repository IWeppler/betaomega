import { headers } from "next/headers";
import Image from "next/image";
import { listSites } from "@/platform/sites/server";

// The start page of the panel's host: every active site, each with its image and a link (docs/ROADMAP.md, C4). Inactive sites stay out, as on
// their own hosts. Locally (panel.localhost) the links go to each site's .localhost host on the same port, so the apps can be seen while working.
export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "Nuestras apps | BetaOmega" } };

type App = { id: string; name: string; href: string; host: string; image?: string };

/** The site's own address, or its .localhost one when the page itself is open on a .localhost host. */
function addressOf(site: { url: string; domains: string[] }, requestHost: string) {
  const [hostname, port] = requestHost.split(":");
  const local = hostname.endsWith(".localhost") ? site.domains.find(domain => domain.endsWith(".localhost")) : undefined;
  if (local) return { href: `http://${local}${port ? `:${port}` : ""}`, host: local };
  return { href: site.url, host: new URL(site.url).host };
}

export default async function AppsPage() {
  const [sites, requestHeaders] = await Promise.all([listSites(), headers()]);
  const requestHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const apps: App[] = sites.map(site => ({ id: site.id, name: site.name, image: site.panelIcon, ...addressOf(site, requestHost) }));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-10 px-5 py-10 sm:px-8 sm:py-14">
      <header className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2 font-semibold tracking-tight">
          <Image src="/betayomega-icon-192.png" alt="" width={28} height={28} className="rounded-field" />
          BetaOmega
        </p>
        <a href="/ingresar" className="flex min-h-control items-center rounded-control border border-line-strong bg-surface px-4 font-medium hover:bg-sunken">
          Ingresar
        </a>
      </header>

      <section aria-labelledby="apps-title" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 id="apps-title" className="font-display text-3xl font-semibold text-balance">Nuestras apps</h1>
          <p className="max-w-prose text-muted">Todas usan la misma cuenta: entrás una vez y te reconocen en todas.</p>
        </div>

        {apps.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-6 text-muted">Todavía no hay apps publicadas.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {apps.map(app => (
              <li key={app.id}>
                <a
                  href={app.href}
                  className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card transition-shadow duration-150 hover:shadow-lift"
                >
                  <span className="relative grid aspect-square place-items-center overflow-hidden rounded-field bg-sunken">
                    {app.image ? (
                      <Image src={app.image} alt="" fill sizes="(min-width: 1024px) 240px, (min-width: 640px) 30vw, 45vw" className="object-cover transition-transform duration-300 ease-standard group-hover:scale-105" />
                    ) : (
                      <span aria-hidden="true" className="font-display text-5xl font-semibold text-muted">{app.name.charAt(0)}</span>
                    )}
                  </span>
                  <span className="flex flex-col gap-0.5 px-1 pb-1">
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
