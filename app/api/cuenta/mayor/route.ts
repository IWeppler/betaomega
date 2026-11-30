import { confirmAdult } from "@/platform/accounts/server";

// On a site's host: keeps on the account that the person confirmed being over 21 (docs/ROADMAP.md, C2).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = confirmAdult;
