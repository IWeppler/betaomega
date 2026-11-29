import { getVotes, postVote } from "@/modules/strategies/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = getVotes;
export const POST = postVote;
