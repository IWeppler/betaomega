// A person's votes as their profile shows them (docs/ROADMAP.md, C2): each voted strategy with the solution that fits the vote. «Me identifiqué»
// (they do it themselves) gets the solution for oneself; «Identifiqué» (they saw it in someone else), the one for when one witnesses it. Pure.

import { solutionHeadings } from "./speech.ts";
import type { Strategy } from "./strategy.ts";
import { voteKinds, type VoteKind } from "./votes.ts";

export type ProfileVote = {
  strategy: Pick<Strategy, "id" | "slug" | "name" | "severity">;
  kind: VoteKind;
  label: string;
  solution: { heading: string; text: string } | null;
};

/** How many votes of each kind, for the summary card of a site on the profile. */
export function voteTally(votes: Pick<ProfileVote, "kind">[]): Record<VoteKind, number> & { total: number } {
  const self = votes.filter(vote => vote.kind === "self").length;
  const other = votes.filter(vote => vote.kind === "other").length;
  return { self, other, total: self + other };
}

/** The votes on strategies still published, in the votes' order (the latest first). A strategy no longer published is left out. */
export function profileVotes(votes: { strategyId: string; kind: VoteKind }[], published: Strategy[]): ProfileVote[] {
  const byId = new Map(published.map(strategy => [strategy.id, strategy]));
  return votes.flatMap(vote => {
    const strategy = byId.get(vote.strategyId);
    if (!strategy) return [];
    const key = vote.kind === "self" ? "solutionText" : "witnessSolutionText";
    const text = strategy[key].trim();
    return [{
      strategy: { id: strategy.id, slug: strategy.slug, name: strategy.name, severity: strategy.severity },
      kind: vote.kind,
      label: voteKinds.find(kind => kind.id === vote.kind)?.label ?? "",
      solution: text ? { heading: solutionHeadings[key], text } : null,
    }];
  });
}
