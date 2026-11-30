import { redeemHandoff } from "@/platform/accounts/server";

// On a site's host: turns the one-time code into the site's own session (docs/ROADMAP.md, C2).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = redeemHandoff;
