import { signInWithPassword } from "@/platform/accounts/server";

// An administrator signs in with their email and the panel's password, from /ingresar (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = signInWithPassword;
