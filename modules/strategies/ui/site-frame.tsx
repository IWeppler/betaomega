import type { ReactNode } from "react";
import Link from "next/link";
import { InstallApp } from "@/shared/ui/install-app";
import { faqPath } from "../domain/strategy";

/**
 * The footer of a strategy site, under every public page. No top bar: the home page opens on its title and its way in (as a guest or with an
 * account), and every other page links back.
 * `main` grows to fill the layout's column, so on the home page (StrategiesLanding) main and footer take exactly one screen.
 */
export function SiteFrame({ siteName, children }: { siteName: string; children: ReactNode }) {
  return <>
    <main className="flex grow flex-col">{children}</main>
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <p className="m-0 text-sm text-muted">© {new Date().getFullYear()} {siteName}.</p>
          <Link href={faqPath} className="inline-flex min-h-11 items-center text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink">Preguntas frecuentes</Link>
        </div>
        <InstallApp label="Instalar aplicación"
          className="inline-flex min-h-control cursor-pointer items-center gap-2 border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors duration-150 hover:bg-sunken"
          helpClassName="m-0 basis-full text-sm text-muted sm:text-right" />
      </div>
    </footer>
  </>;
}
