import { getStrategies, patchStrategy } from "@/modules/strategies/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getStrategies;
export const PATCH = patchStrategy;
