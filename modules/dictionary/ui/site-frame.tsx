import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { SiteName } from "./site-name";

/** A thin bar with the site's icon and name, and a quiet footer: the page itself is the translator. */
export function SiteFrame({ siteName, icon, children }: { siteName: string; icon?: string; children: ReactNode }) {
  return <>
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-3 rounded-control text-ink no-underline">
          {icon && <Image src={icon} alt="" width={36} height={36} priority className="size-9 rounded-lg" />}
          <span className="font-display text-2xl font-semibold tracking-tight"><SiteName names={[siteName, "El lenguaje del Cielo"]} /></span>
        </Link>
      </div>
    </header>
    <main className="flex grow flex-col">{children}</main>
    {/* Frosted like the notes above it, so the line reads over the site's picture. */}
    <footer className="border-t border-white/60 bg-surface/70 backdrop-blur-md">
      <p className="mx-auto m-0 max-w-6xl px-4 py-5 text-sm text-ink sm:px-6">© {new Date().getFullYear()} {siteName} · El lenguaje del Cielo</p>
    </footer>
  </>;
}
