import { getMyVotes } from "@/modules/strategies/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getMyVotes;
