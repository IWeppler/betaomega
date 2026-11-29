// What readers say of a strategy on its page: «Me identifiqué» (they do it themselves) or «Identifiqué» (they recognized it in somebody else).
// One vote per browser and strategy, that can be changed or taken back. Pure: the API, the page, the panel and the tests.

export const voteKinds = [
  { id: "self", label: "Me identifiqué", hint: "La reconocí en mí." },
  { id: "other", label: "Identifiqué", hint: "La reconocí en otra persona." },
] as const;
export type VoteKind = (typeof voteKinds)[number]["id"];

/** The counts of one strategy, and what this browser chose (null: nothing yet). */
export type VoteCounts = { self: number; other: number; mine: VoteKind | null };
/** The panel's counts per strategy id. */
export type VoteTotals = Record<string, { self: number; other: number }>;

/** Votes one address may cast or change in an hour, across the site's strategies. Enough for a person, a wall for a script. */
export const maxVotesPerHour = 60;

export const isVoteKind = (value: unknown): value is VoteKind => voteKinds.some(kind => kind.id === value);

function fail(message: string): never {
  throw new Error(message);
}

/** Checks what the browser sent: the strategy and the vote, or null to take it back. Throws on anything else. */
export function cleanVote(value: unknown): { strategyId: string; kind: VoteKind | null } {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("Voto inválido.");
  const data = value as Record<string, unknown>;
  if (typeof data.strategyId !== "string" || !/^[\w-]{1,100}$/.test(data.strategyId)) fail("Estrategia inválida.");
  if (data.kind !== null && !isVoteKind(data.kind)) fail("Voto inválido.");
  return { strategyId: data.strategyId, kind: data.kind };
}

const count = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;

/** Reads the counts the base answered; anything odd counts as zero. */
export function cleanVoteCounts(value: unknown): VoteCounts {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return { self: count(data.self), other: count(data.other), mine: isVoteKind(data.mine) ? data.mine : null };
}

export function cleanVoteTotals(value: unknown): VoteTotals {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([id, counts]) => {
    const { self, other } = cleanVoteCounts(counts);
    return [id, { self, other }];
  }));
}

/** Pressing the option already chosen takes the vote back; pressing the other one moves it. */
export const nextVote = (mine: VoteKind | null, pressed: VoteKind): VoteKind | null => mine === pressed ? null : pressed;

/** The counts as they will be once `kind` is this browser's vote, shown before the server answers. */
export function withVote(counts: VoteCounts, kind: VoteKind | null): VoteCounts {
  const next = { ...counts, mine: kind };
  if (counts.mine) next[counts.mine] = Math.max(0, next[counts.mine] - 1);
  if (kind) next[kind] += 1;
  return next;
}
