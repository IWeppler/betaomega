"use client";

import { useCallback, useEffect, useState } from "react";
import { cleanStrategyList, type Solution, type Strategy, type StrategyChange, type StrategyList } from "../domain/strategy";
import { cleanVoteTotals, type VoteTotals } from "../domain/votes";

/** The voces sagradas that can answer a strategy, and where they live. */
export type Solutions = { siteName: string; siteUrl: string; solutions: Solution[] };

/** Every route of this module answers `{ error }` with a message for the person, so that message is what gets thrown. */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return data;
}

/** Somebody else changed or deleted the strategy after it was opened: `current` is what is stored now (null when deleted), `list` the stored list. */
export class StrategyConflict extends Error {
  constructor(message: string, readonly current: Strategy | null, readonly list: StrategyList) { super(message); }
}

/** Sends one edit (see StrategyChange) and resolves to the stored list; throws StrategyConflict, or an Error with a message for the person. */
export async function sendChange(url: string, change: StrategyChange): Promise<StrategyList> {
  const response = await fetch(url, { method: "PATCH", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
  const data = await response.json().catch(() => null) as { error?: string; list?: unknown; conflict?: unknown } | null;
  if (response.status === 409 && data?.list && data.conflict !== undefined) {
    const list = cleanStrategyList(data.list);
    throw new StrategyConflict(data.error ?? "Otra persona cambió esta estrategia mientras la editabas.", list.strategies.find(s => s.id === change.id) ?? null, list);
  }
  if (!response.ok || !data?.list) throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return cleanStrategyList(data.list);
}

/** The site's list, its solutions and the readers' votes (null when they could not be read), loaded once the screen is on; `load` reads them again. */
export function useStrategies(siteId: string) {
  const url = `/api/sites/${siteId}/strategies`;
  const [list, setList] = useState<StrategyList | null>(null);
  const [solutions, setSolutions] = useState<Solutions | null>(null);
  const [votes, setVotes] = useState<VoteTotals | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const data = await request<{ list: unknown; solutions: Solutions | null; votes?: unknown }>(url);
      setList(cleanStrategyList(data.list));
      setSolutions(data.solutions);
      setVotes(data.votes ? cleanVoteTotals(data.votes) : null);
      setError("");
    } catch (failure) { setError((failure as Error).message); }
  }, [url]);
  // After the effect, not in it: the first read starts once the screen is on.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  return { url, list, setList, solutions, votes, error, load };
}
