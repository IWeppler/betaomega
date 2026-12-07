import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicSong } from "@/modules/music/server";
import { SongScreen } from "@/modules/music/ui/public";
import { musicCatalog, musicSite } from "../../public-data";

type Props = { params: Promise<{ site: string; slug: string }> };

// A song's own page. ISR like the home page: rendered on the first visit, kept an hour or until the panel saves (publicTags.music).
export function generateStaticParams() { return []; }
export const revalidate = 3600;

async function songOf(params: Props["params"]) {
  const site = await musicSite(params);
  if (!site) return null;
  const song = await publicSong(site.id, (await params).slug).catch(() => null);
  const track = song && (await musicCatalog(site.id)).tracks.find(item => item.id === song.id);
  return song && track ? { site, song, track } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await songOf(params);
  if (!found) return {};
  const { track } = found;
  const description = `${track.title}, de ${track.artist}: escuchala con su letra.`;
  return { title: track.title, description, alternates: { canonical: `/cancion/${track.slug}` }, openGraph: { title: track.title, description, images: track.cover ? [track.cover] : undefined } };
}

export default async function SongPage({ params }: Props) {
  const found = await songOf(params);
  if (!found) notFound();
  return <SongScreen trackId={found.song.id} lyrics={found.song.lyrics} />;
}
