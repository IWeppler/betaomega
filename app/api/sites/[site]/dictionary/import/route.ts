import { postImport } from "@/modules/dictionary/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A bulk upload of a few thousand rows writes in several requests to the base.
export const maxDuration = 60;
export const POST = postImport;
