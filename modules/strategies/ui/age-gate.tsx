"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

/**
 * The way in from the home page: the visitor ticks that they are over 21 before «Ingresar» works. It is only a confirmation in the
 * browser, nothing is stored and the strategies' pages stay reachable by their address.
 */
export function AgeGate({ href }: { href: string }) {
  const [adult, setAdult] = useState(false);
  const button = "mt-2 inline-flex min-h-14 items-center gap-2 px-8 text-lg font-semibold no-underline transition-colors duration-150";

  return (
    <div className="mt-2 grid justify-items-center gap-4">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-lg text-ink">
        <input
          type="checkbox"
          checked={adult}
          onChange={(event) => setAdult(event.target.checked)}
          className="size-5 cursor-pointer accent-accent"
        />
        Confirmo que soy mayor de 21 años
      </label>
      {adult ? (
        <Link href={href} className={`${button} bg-accent text-accent-ink hover:bg-accent-hover`}>
          Ingresar
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" disabled className={`${button} cursor-not-allowed bg-accent text-accent-ink opacity-55`}>
          Ingresar
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
