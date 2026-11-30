import { finishGoogleSignIn } from "@/platform/accounts/server";

// The one return address registered in Google, for every site: it has to match exactly, so this path does not change (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = finishGoogleSignIn;
