import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { AccountBadge } from "./listen/account-badge";
import { NowPlayingAside } from "./listen/now-playing-aside";
import { LogoMark } from "./logo-mark";

/**
 * A bar with the site's icon and name on the left and the person's account on the right (with the preview's strip above, in the panel); the
 * page; and its footer, which the player's bar (after it) never covers. On a computer the page and its footer make one column of boxes, 12 px
 * apart, and the panel of the song that plays stands beside them, the whole height between the bar and the player. Bar, gaps and player share
 * the ground, with no lines: only the boxes stand out.
 */
export function SiteFrame({ siteName, icon, home = "/", preview = false, children }: {
  siteName: string; icon?: string; home?: string; preview?: boolean; children: ReactNode;
}) {
  return <>
    <header className="sticky top-0 z-30 bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:bg-bg lg:backdrop-blur-none">
      {preview && <p className="m-0 flex min-h-9 items-center justify-center bg-accent px-4 py-2 text-center text-sm font-semibold text-accent-ink lg:h-9 lg:truncate lg:py-0">
        Vista previa: el sitio está apagado y solo lo ven quienes administran el panel.
      </p>}
      <div className="flex h-16 min-h-16 items-center justify-between gap-4 px-4 sm:px-6 max-lg:mx-auto max-lg:max-w-6xl">
        <Link href={home} className="inline-flex min-h-11 items-center gap-3 rounded-control text-ink no-underline">
          {icon ? <Image src={icon} alt="" width={36} height={36} priority className="size-9 rounded-lg" /> : <LogoMark className="size-9" />}
          <span className="font-display text-2xl font-bold tracking-tight">{siteName}</span>
        </Link>
        <AccountBadge />
      </div>
    </header>
    {/* grow, each for its own reason: the row fills the page's height (the footer and the player stay at the bottom of a short page); the
        column takes every pixel the side panel leaves, so the boxes reach it with only the 12 px gap; main pushes the footer down. */}
    <div className="flex w-full grow gap-3 lg:px-3">
      <div className="flex min-w-0 grow flex-col">
        <main className="flex min-w-0 grow flex-col">{children}</main>
        <footer className="lg:my-3 lg:rounded-[1.25rem] lg:bg-surface">
          <p className="m-0 px-4 py-5 text-sm text-muted sm:px-6 max-lg:mx-auto max-lg:max-w-6xl">© {new Date().getFullYear()} {siteName}</p>
        </footer>
      </div>
      <NowPlayingAside />
    </div>
  </>;
}
