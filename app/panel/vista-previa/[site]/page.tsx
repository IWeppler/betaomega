import { notFound, redirect } from "next/navigation";
import { FrequencySite } from "@/modules/frequencies/ui/public";
import { publicCatalog } from "@/modules/music/server";
import { MusicApp, MusicSite } from "@/modules/music/ui/public";
import { publicHome } from "@/modules/sauna/server";
import { SiteFrame, SiteHome } from "@/modules/sauna/ui/public";
import { isAdmin } from "@/platform/auth/server";
import { getPanelSite } from "@/platform/sites/server";
import { appIcon } from "@/shared/lib/static-icons";

export const dynamic = "force-dynamic";

// How to see a site before publishing it: behind the panel's session, so an inactive site stays closed to everyone else. Only the kinds in
// previewKinds (lib/sites.ts) have one; the panel offers «Vista previa» for no other.
export default async function PreviewPage({ params }: { params: Promise<{ site: string }> }) {
  if (!await isAdmin()) redirect("/ingresar");
  const site = await getPanelSite((await params).site);
  const home = `/vista-previa/${site?.id}`;
  if (site?.kind === "conversor") return <FrequencySite siteName={site.name} icon={site.panelIcon} preview />;
  if (site?.kind === "musica" && site.music) {
    const icon = site.music.icon ? appIcon(site.music.icon, 64) : undefined;
    const catalog = await publicCatalog(site.id).catch(() => ({ categories: [], tracks: [], topIds: [] }));
    return <MusicSite siteId={site.id} siteName={site.name} accent={site.music.accent} icon={icon || undefined} catalog={catalog} home={home} preview>
      <MusicApp siteName={site.name} />
    </MusicSite>;
  }
  if (site?.kind !== "sauna") notFound();
  const data = await publicHome(site.id, { termsHref: `${home}/terminos`, preview: true });
  if (!data) notFound();
  return <SiteFrame siteName={site.name} home={home} termsHref={`${home}/terminos`} preview><SiteHome data={data} reserveHref={`${home}/reservar`} /></SiteFrame>;
}
