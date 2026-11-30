import { openPanel } from "@/platform/accounts/server";

// Opens the panel for an administrator's account, from /ingresar (docs/ROADMAP.md, C1).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = openPanel;
