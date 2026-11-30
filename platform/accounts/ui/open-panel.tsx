"use client";

import { useEffect } from "react";

/**
 * Leaves for the panel from the browser itself. The panel's cookie is SameSite=Strict: on the redirects that come back from Google it would not
 * come along, and the panel would send the person here again. A navigation started by this page does carry it. The link is there if scripts fail.
 */
export function OpenPanel({ href }: { href: string }) {
  useEffect(() => { window.location.replace(href); }, [href]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-5 py-12">
      <p role="status" className="text-muted">Entrando al panel…</p>
      <a href={href} className="font-medium text-accent-text underline underline-offset-4">Si no pasa nada, tocá acá.</a>
    </main>
  );
}
