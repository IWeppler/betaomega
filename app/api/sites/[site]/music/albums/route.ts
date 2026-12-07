import { patchAlbum, postAlbum, removeAlbum } from "@/modules/music/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = postAlbum;
export const PATCH = patchAlbum;
export const DELETE = removeAlbum;
