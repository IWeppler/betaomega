import { patchCategory, postCategory, removeCategory } from "@/modules/music/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = postCategory;
export const PATCH = patchCategory;
export const DELETE = removeCategory;
