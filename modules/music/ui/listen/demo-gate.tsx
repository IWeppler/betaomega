"use client";

import { useCallback, useEffect, useRef } from "react";
import { demoReturnParam } from "../../domain/metrics";
import { demoSeconds } from "../../domain/player";
import { Cover } from "./pieces";
import { usePlayer } from "./player";

/**
 * When a demo ends (no account: the first 20 seconds of a song), an invitation to sign up or sign in, which come back to this very page. «Ahora
 * no» closes it; the demo can be heard again. For the panel's metrics it reports that the invitation opened and, when the person comes back
 * signed in (the return address carries the song), that too; the server decides what counts.
 */
export function DemoGate() {
  const { demoEnded, closeDemo, current, account, siteId } = usePlayer();
  const first = useRef<HTMLAnchorElement>(null);

  const report = useCallback((kind: "invite" | "return", trackId: string) => {
    void fetch(`/api/sites/${siteId}/music/demo`, {
      method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, trackId }),
    }).catch(() => undefined);
  }, [siteId]);

  const invited = current && demoEnded ? current.id : null;
  useEffect(() => { if (invited) report("invite", invited); }, [invited, report]);

  // Back from the invitation: counted once the account is known, and the mark leaves the address so a reload or a shared link does not repeat it.
  useEffect(() => {
    if (account.loading) return;
    const url = new URL(window.location.href);
    const trackId = url.searchParams.get(demoReturnParam);
    if (!trackId) return;
    if (account.account) report("return", trackId);
    url.searchParams.delete(demoReturnParam);
    window.history.replaceState(window.history.state, "", url);
  }, [account, report]);

  useEffect(() => {
    if (!demoEnded) return;
    const opener = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeDemo(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); opener?.focus?.(); };
  }, [demoEnded, closeDemo]);

  if (!demoEnded || !current || account.loading) return null;
  const target = new URL(window.location.href);
  target.searchParams.set(demoReturnParam, current.id);
  const back = { volver: target.href };
  const signUp = `${account.signIn}?${new URLSearchParams({ modo: "registro", ...back })}`;
  const signIn = `${account.signIn}?${new URLSearchParams(back)}`;
  return <div className="fixed inset-0 z-60 grid grid-rows-1 place-items-end bg-black/70 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm sm:place-items-center" onClick={event => { if (event.target === event.currentTarget) closeDemo(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="demo-title" aria-describedby="demo-text"
      className="grid max-h-full w-full max-w-md grid-cols-1 content-start gap-5 overflow-y-auto overscroll-contain rounded-[1.5rem] border border-line bg-surface p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] text-ink shadow-[0_24px_80px_rgb(0_0_0/0.6)] sm:pb-6">
      <div className="flex items-center gap-4">
        <Cover src={current.cover} sizes="64px" className="size-16 rounded-xl" />
        <div className="grid min-w-0">
          <p className="m-0 text-sm font-semibold text-muted">Terminó la demo de {demoSeconds} segundos</p>
          <p className="m-0 truncate text-lg font-bold">{current.title}</p>
        </div>
      </div>
      <div className="grid gap-2">
        <h2 id="demo-title" className="m-0 font-display text-2xl font-bold tracking-tight text-balance">Registrate para escuchar la canción completa</h2>
        <p id="demo-text" className="m-0 text-muted">Con tu cuenta escuchás todas las canciones enteras, con su letra, y guardás tus favoritas. Es gratis.</p>
      </div>
      <div className="grid gap-2">
        <a ref={first} href={signUp} className="inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-6 font-bold text-accent-ink no-underline transition-[background-color,scale] duration-150 hover:bg-accent-hover active:scale-[0.98] motion-reduce:active:scale-100">
          Crear mi cuenta
        </a>
        <a href={signIn} className="inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold text-ink no-underline ring-1 ring-line-strong transition-colors hover:bg-ink/10">
          Ya tengo cuenta, ingresar
        </a>
        <button type="button" onClick={closeDemo} className="min-h-11 rounded-full px-6 text-sm font-semibold text-muted transition-colors hover:text-ink">Ahora no</button>
      </div>
    </section>
  </div>;
}
