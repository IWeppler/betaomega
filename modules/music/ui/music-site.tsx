import type { CSSProperties, ReactNode } from "react";
import { Figtree } from "next/font/google";
import type { PublicCatalog } from "../domain/player";
import { DemoGate } from "./listen/demo-gate";
import { NowPlaying } from "./listen/now-playing";
import { PlayerBar } from "./listen/player-bar";
import { MusicPlayer } from "./listen/player";
import { SiteFrame } from "./site-frame";

// Figtree for titles and reading: round and clear, made for screens. latin-ext for the accents of the song titles.
const sans = Figtree({ subsets: ["latin", "latin-ext"], weight: "variable", display: "swap", variable: "--font-music" });

/**
 * The whole page of a music site: its dark theme, its accent (sites.options), its frame and the player, which lives here so it keeps playing
 * between pages. The public layout and the panel's preview of an inactive site both draw through here, so the preview looks like the real thing.
 * `home` is where the name in the bar leads.
 */
export function MusicSite({ siteId, siteName, accent, icon, catalog, home = "/", preview = false, children }: {
  siteId: string; siteName: string; accent: string; icon?: string; catalog: PublicCatalog; home?: string; preview?: boolean; children: ReactNode;
}) {
  // --music-bar: the height of the top bar on a computer (4rem, and the preview's strip inside it), which the side panel and the lyrics view
  // sit under.
  return <div data-theme="musica" className={`${sans.variable} flex min-h-dvh flex-col bg-bg font-text text-ink`}
    style={{ "--color-accent": accent, "--music-bar": preview ? "6.25rem" : "4rem" } as CSSProperties}>
    <MusicPlayer siteId={siteId} catalog={catalog} home={home} offlineEnabled={!preview}>
      <SiteFrame siteName={siteName} icon={icon} home={home} preview={preview}>{children}</SiteFrame>
      <PlayerBar />
      <NowPlaying />
      <DemoGate />
    </MusicPlayer>
  </div>;
}
