"use client";

import { useCallback, useEffect, useState } from "react";
import { cleanStrategyList, type Solution, type StrategyList } from "../domain/strategy";

/** The voces sagradas that can answer a strategy, and where they live. */
export type Solutions = { siteName: string; siteUrl: string; solutions: Solution[] };

/** Every route of this module answers `{ error }` with a message for the person, so that message is what gets thrown. */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null) as ({ error?: string } & T) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return data;
}

/** The site's list and its solutions, loaded once the screen is on; `load` reads them again. */
export function useStrategies(siteId: string) {
  const url = `/api/sites/${siteId}/strategies`;
  const [list, setList] = useState<StrategyList | null>(null);
  const [solutions, setSolutions] = useState<Solutions | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const data = await request<{ list: unknown; solutions: Solutions | null }>(url);
      setList(cleanStrategyList(data.list));
      setSolutions(data.solutions);
      setError("");
    } catch (failure) { setError((failure as Error).message); }
  }, [url]);
  // After the effect, not in it: the first read starts once the screen is on.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  return { url, list, setList, solutions, error, load };
}
