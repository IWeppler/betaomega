import { notFound, redirect } from "next/navigation";
import { publicCatalog, publicSong } from "@/modules/music/server";
import { MusicSite, SongScreen } from "@/modules/music/ui/public";
import { isAdmin } from "@/platform/auth/server";
import { getPanelSite } from "@/platform/sites/server";
import { appIcon } from "@/shared/lib/static-icons";

export const dynamic = "force-dynamic";

// A song's page in the preview of an inactive music site, behind the panel's session (see ../../page.tsx).
export default async function PreviewSongPage({ params }: { params: Promise<{ site: string; slug: string }> }) {
  if (!await isAdmin()) redirect("/ingresar");
  const { site: id, slug } = await params;
  const site = await getPanelSite(id);
  if (site?.kind !== "musica" || !site.music) notFound();
  const [catalog, song] = await Promise.all([publicCatalog(site.id), publicSong(site.id, slug)]).catch(() => [null, null] as const);
  if (!catalog || !song) notFound();
  const icon = site.music.icon ? appIcon(site.music.icon, 64) : undefined;
  return <MusicSite siteId={site.id} siteName={site.name} accent={site.music.accent} icon={icon || undefined} catalog={catalog} home={`/vista-previa/${site.id}`} preview>
    <SongScreen trackId={song.id} lyrics={song.lyrics} />
  </MusicSite>;
}
