import { siteMe } from "@/platform/accounts/server";

// On a site's host: who is signed in, for the person icon and the age gate (docs/ROADMAP.md, C2).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = siteMe;
