import Link from "next/link";
import type { ReactNode } from "react";

/** Header and footer of a strategy site, around every public page. */
export function SiteFrame({ siteName, children }: { siteName: string; children: ReactNode }) {
  return <>
    <header className="border-b border-line">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center px-4 sm:px-6">
        <Link href="/" className="font-display text-2xl font-bold tracking-tight text-ink no-underline">{siteName}</Link>
      </div>
    </header>
    <main>{children}</main>
    <footer className="border-t border-line">
      <p className="mx-auto m-0 max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">© {new Date().getFullYear()} {siteName}.</p>
    </footer>
  </>;
}
