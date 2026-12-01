import { getApps, patchApp } from "@/modules/apps/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getApps;
export const PATCH = patchApp;
