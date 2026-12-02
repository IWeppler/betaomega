"use client";

import { useEffect, useState } from "react";
import { useSiteAccount } from "@/platform/accounts/ui/site-account";
import { voteKinds } from "../domain/votes";

type Tally = { self: number; other: number; total: number };
const count = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0);

/**
 * Under «Preguntas frecuentes» and «Tu perfil», only for someone signed in: how many strategies they recognized (all their votes, in themselves
 * or in someone else), with the split below. Read after the page is on screen, because the page is cached. Signed out, while asking, or if
 * the count cannot be read, nothing shows.
 */
export function MyVoteCount({ siteId }: { siteId: string }) {
  const session = useSiteAccount();
  const signedIn = !session.loading && Boolean(session.account);
  const [tally, setTally] = useState<Tally | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch(`/api/sites/${siteId}/strategies/votes/mine`, { cache: "no-store", credentials: "same-origin" })
      .then(response => (response.ok ? response.json() : null))
      .then((data: Partial<Tally> | null) => {
        if (live && data) setTally({ self: count(data.self), other: count(data.other), total: count(data.total) });
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [signedIn, siteId]);
  if (!signedIn || !tally) return null;
  const label = (id: "self" | "other") => voteKinds.find(kind => kind.id === id)?.label ?? "";
  return <p className="m-0 grid justify-items-center gap-1">
    <span className="flex items-baseline gap-2.5">
      <span className="font-display text-4xl/none font-bold text-ink tabular-nums">{tally.total}</span>
      <span className="text-sm font-semibold tracking-widest text-muted uppercase">
        {tally.total === 1 ? "estrategia reconocida" : "estrategias reconocidas"}
      </span>
    </span>
    {tally.total > 0 && <span className="text-sm text-muted tabular-nums">{tally.self} {label("self")} · {tally.other} {label("other")}</span>}
  </p>;
}
