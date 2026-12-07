import { patchTrack, postTrack, removeTrack } from "@/modules/music/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = postTrack;
export const PATCH = patchTrack;
export const DELETE = removeTrack;
