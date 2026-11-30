import { issueHandoff } from "@/platform/accounts/server";

// On the panel's host: carries the signed-in account to a site with a one-time code (docs/ROADMAP.md, C2).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = issueHandoff;
