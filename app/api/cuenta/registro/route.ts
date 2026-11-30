import { register } from "@/platform/accounts/server";

// Registers a new account with its own password, from /ingresar (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = register;
