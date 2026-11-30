import { startGoogleSignIn } from "@/platform/accounts/server";

// Visitors' accounts: leaves for Google from the sign-in page (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = startGoogleSignIn;
