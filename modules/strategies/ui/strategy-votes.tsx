"use client";

import { useEffect, useState } from "react";
import { cleanVoteCounts, nextVote, voteKinds, withVote, type VoteCounts, type VoteKind } from "../domain/votes";

/**
 * «Me identifiqué» and «Identifiqué» on a strategy's page, each with how many chose it. The page is cached, so the counts are read once it is
 * on screen. A press shows its result at once and the server's answer replaces it; pressing the chosen option again takes the vote back.
 * If the counts cannot be read, the buttons still work, without numbers.
 */
export function StrategyVotes({ siteId, strategyId }: { siteId: string; strategyId: string }) {
  const url = `/api/sites/${siteId}/strategies/votes`;
  const [counts, setCounts] = useState<VoteCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`${url}?strategy=${encodeURIComponent(strategyId)}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (live && data) setCounts(cleanVoteCounts(data)); })
      .catch(() => undefined)
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [url, strategyId]);

  const press = async (pressed: VoteKind) => {
    if (busy) return;
    const before = counts;
    const kind = nextVote(before?.mine ?? null, pressed);
    if (before) setCounts(withVote(before, kind));
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ strategyId, kind }) });
      const data = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo guardar tu voto. Probá de nuevo.");
      setCounts(cleanVoteCounts(data));
    } catch (failure) {
      setCounts(before);
      setError(failure instanceof Error ? failure.message : "No se pudo guardar tu voto. Probá de nuevo.");
    } finally { setBusy(false); }
  };

  return <section className="grid gap-4" aria-labelledby="strategy-votes" aria-busy={loading}>
    <h2 id="strategy-votes" className="m-0 font-display text-3xl font-bold text-ink">¿La reconocés?</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      {voteKinds.map(kind => {
        const chosen = counts?.mine === kind.id;
        return <button key={kind.id} type="button" aria-pressed={chosen} disabled={busy} onClick={() => void press(kind.id)}
          className={`grid min-h-16 grid-cols-[1fr_auto] items-center gap-x-4 border px-5 py-3 text-left transition-colors duration-150 disabled:cursor-wait ${chosen
            ? "border-accent bg-accent text-accent-ink hover:bg-accent-hover"
            : "border-line-strong bg-surface text-ink hover:bg-sunken"}`}>
          <span className="grid gap-0.5">
            <span className="text-lg font-semibold">{kind.label}</span>
            <span className={`text-sm ${chosen ? "text-accent-ink" : "text-muted"}`}>{kind.hint}</span>
          </span>
          <span className="font-display text-2xl font-bold tabular-nums">
            {counts ? counts[kind.id] : loading ? <span className="text-muted" aria-hidden="true">…</span> : null}
          </span>
        </button>;
      })}
    </div>
    <p role="status" className={`m-0 min-h-6 text-sm ${error ? "text-danger" : "text-muted"}`}>
      {error || (counts?.mine ? "Tu voto quedó guardado. Apretalo otra vez para quitarlo." : "")}
    </p>
  </section>;
}
