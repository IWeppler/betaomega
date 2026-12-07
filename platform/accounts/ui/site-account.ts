"use client";

import { useEffect, useState } from "react";

// Who is signed in on this site, asked once per page load to the site's own /api/cuenta/yo (docs/ROADMAP.md, C2). The public pages are cached
// HTML, so the person is only known in the browser. Every component that asks shares the same request.

/** `picture`: the Google photo's address, or null (the initial stands in). */
export type SiteAccount = { name: string; adult: boolean; picture?: string | null };
export type SiteAccountState = { loading: true } | { loading: false; account: SiteAccount | null; signIn: string; profile: string };

let request: Promise<SiteAccountState> | null = null;

function load(): Promise<SiteAccountState> {
  request ??= fetch("/api/cuenta/yo", { cache: "no-store", credentials: "same-origin" })
    .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then((body: { account: SiteAccount | null; signIn: string; profile: string }) => ({ loading: false as const, ...body }))
    // Without an answer the site works as before, signed out; the person icon still leads to the sign-in.
    .catch(() => ({ loading: false as const, account: null, signIn: "/ingresar", profile: "/perfil" }));
  return request;
}

export function useSiteAccount(): SiteAccountState {
  const [state, setState] = useState<SiteAccountState>({ loading: true });
  useEffect(() => {
    let live = true;
    void load().then(next => { if (live) setState(next); });
    return () => { live = false; };
  }, []);
  return state;
}

/** Tells the account that the person confirmed being over 21. Fire and forget: the page goes on at once; `keepalive` lets it finish. */
export function confirmAdultOnAccount() {
  void fetch("/api/cuenta/mayor", { method: "POST", keepalive: true, credentials: "same-origin" }).catch(() => undefined);
  request = null;
}
