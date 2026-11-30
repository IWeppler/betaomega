import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { rpc, siteTable } from "@/platform/db";
import { cleanVoteCounts, cleanVoteTotals, type VoteKind } from "../domain/votes";

// Server-only access to the strategy votes (supabase/schema.sql, «Votos de las estrategias»). Every call is scoped to one site.

const secret = () => process.env.ANKORA_SESSION_SECRET || "";
const keyed = (purpose: string, value: string) => createHmac("sha256", secret()).update(`${purpose}:${value}`).digest("hex").slice(0, 32);

/** A new browser's random id, kept in its cookie. The base only ever sees its keyed hash (`voterOf`). */
export const newVoterId = () => randomBytes(16).toString("hex");
export const isVoterId = (value: string | undefined): value is string => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
export const voterOf = (voterId: string) => keyed("strategy-voter", voterId);
/** A signed-in person votes as their account: one vote per account and strategy, from any browser. */
export const accountVoterOf = (accountId: string) => keyed("strategy-account", accountId);
/** Enough to count votes per address, useless to find the person. */
export const hashAddress = (address: string) => keyed("strategy-vote-ip", address);

export async function voteCounts(siteId: string, strategyId: string, voter: string | null) {
  return cleanVoteCounts(await rpc("strategy_vote_counts", { p_site: siteId, p_strategy: strategyId, p_voter: voter ?? "" }));
}

export async function castVote(siteId: string, strategyId: string, voter: string, kind: VoteKind | null, ipHash: string) {
  return cleanVoteCounts(await rpc("strategy_vote", { p_site: siteId, p_strategy: strategyId, p_voter: voter, p_kind: kind, p_ip: ipHash }));
}

export async function voteTotals(siteId: string) {
  return cleanVoteTotals(await rpc("strategy_vote_totals", { p_site: siteId }));
}

const votes = (siteId: string) => siteTable<{ strategy_id: string; kind: VoteKind; updated_at: string }>("strategy_votes", siteId, "Falta la tabla strategy_votes en Supabase. Corré supabase/schema.sql en el SQL Editor.");

/** Votes this address cast or changed in the last hour, up to `limit` (enough to tell whether it is over the limit). */
export async function recentVotes(siteId: string, ipHash: string, limit: number) {
  const since = new Date(Date.now() - 3600_000).toISOString();
  return (await votes(siteId)(`ip_hash=eq.${encodeURIComponent(ipHash)}&updated_at=gte.${encodeURIComponent(since)}&select=strategy_id&limit=${limit}`)).length;
}

/** Remembers the account on its vote, so the person's profile can list it. */
export async function markVoteAccount(siteId: string, strategyId: string, voter: string, accountId: string) {
  await votes(siteId)(`strategy_id=eq.${encodeURIComponent(strategyId)}&voter=eq.${voter}`, {
    method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ account_id: accountId }),
  });
}

export type AccountVote = { strategyId: string; kind: VoteKind; updatedAt: string };

/** An account's votes on a site, the latest first. */
export async function votesOfAccount(siteId: string, accountId: string): Promise<AccountVote[]> {
  const rows = await votes(siteId)(`account_id=eq.${accountId}&select=strategy_id,kind,updated_at&order=updated_at.desc&limit=500`);
  return rows.filter(row => row.kind === "self" || row.kind === "other").map(row => ({ strategyId: row.strategy_id, kind: row.kind, updatedAt: row.updated_at }));
}
