import { getEntries, patchEntry, postEntry, removeEntry } from "@/modules/dictionary/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getEntries;
export const POST = postEntry;
export const PATCH = patchEntry;
export const DELETE = removeEntry;
