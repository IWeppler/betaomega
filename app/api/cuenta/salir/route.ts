import { signOut } from "@/platform/accounts/server";

// Visitors' accounts: ends the central session (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = signOut;
