import type { ReactNode } from "react";
import { InstallApp } from "@/shared/ui/install-app";

/**
 * The footer of a strategy site, under every public page. No top bar: the home page opens on its title, and every other page links back.
 * `main` grows to fill the layout's column, so on the home page (StrategiesLanding) main and footer take exactly one screen.
 */
export function SiteFrame({ siteName, children }: { siteName: string; children: ReactNode }) {
  return <>
    <main className="flex grow flex-col">{children}</main>
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-8 sm:px-6">
        <p className="m-0 text-sm text-muted">© {new Date().getFullYear()} {siteName}.</p>
        <InstallApp label="Instalar aplicación"
          className="inline-flex min-h-control cursor-pointer items-center gap-2 border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken"
          helpClassName="m-0 basis-full text-sm text-muted sm:text-right" />
      </div>
    </footer>
  </>;
}
