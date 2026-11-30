"use client";

import { ArrowRight, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { confirmAdultOnAccount, useSiteAccount } from "@/platform/accounts/ui/site-account";

/** Set on the way back from signing in: the person ticked the confirmation before leaving, so it is kept on the account they come back with. */
const CONFIRMED_PARAM = "mayor";

/**
 * The way in from the home page. The visitor ticks that they are over 21, then goes in as a guest (only a confirmation in the browser, nothing
 * stored) or with an account («Ingresar»: the one sign-in, to sign in or register, and back here). With an account the confirmation is kept on it
 * (docs/ROADMAP.md, C2), and whoever already gave it goes straight to the strategies without seeing this again. The strategies' pages stay
 * reachable by their address either way.
 */
export function AgeGate({ href }: { href: string }) {
  const [adult, setAdult] = useState(false);
  const router = useRouter();
  const session = useSiteAccount();
  const account = session.loading ? null : session.account;

  useEffect(() => {
    if (!account) return;
    // Back from signing in with the box ticked: kept on the account, and on to the strategies.
    const ticked = new URLSearchParams(window.location.search).get(CONFIRMED_PARAM) === "1";
    if (!account.adult && ticked) confirmAdultOnAccount();
    if (account.adult || ticked) router.replace(href);
  }, [account, href, router]);

  const button = "inline-flex min-h-14 items-center justify-center gap-2 px-8 text-lg font-semibold no-underline transition-colors duration-150";
  const primary = `${button} bg-accent text-accent-ink hover:bg-accent-hover`;
  const secondary = `${button} border border-line-strong bg-surface text-ink hover:bg-sunken`;
  const off = "pointer-events-none cursor-not-allowed opacity-55";

  // Signing in comes back to this page with the confirmation, so it is kept on the account at once.
  const signIn = session.loading
    ? undefined
    : `${session.signIn}?${new URLSearchParams({ volver: `${window.location.origin}/?${CONFIRMED_PARAM}=1` })}`;

  return (
    <div className="mt-2 grid justify-items-center gap-5">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-lg text-ink">
        <input
          type="checkbox"
          checked={adult}
          onChange={(event) => setAdult(event.target.checked)}
          className="size-5 cursor-pointer accent-accent"
        />
        Confirmo que soy mayor de 21 años
      </label>
      {account ? (
        <div className="grid justify-items-center gap-3">
          <p className="m-0 text-muted">Entraste como {account.name}.</p>
          <Link href={href} aria-disabled={!adult} tabIndex={adult ? undefined : -1}
            onClick={() => confirmAdultOnAccount()} className={`${primary} ${adult ? "" : off}`}>
            Ingresar
            <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={href} aria-disabled={!adult} tabIndex={adult ? undefined : -1} className={`${secondary} ${adult ? "" : off}`}>
            Ingresar como invitado
          </Link>
          <a href={adult ? signIn : undefined} aria-disabled={!adult || !signIn} className={`${primary} ${adult && signIn ? "" : off}`}>
            <UserRound size={20} aria-hidden="true" />
            Ingresar
          </a>
        </div>
      )}
      {!adult && <p className="m-0 text-sm text-muted">Tildá la confirmación para seguir.</p>}
    </div>
  );
}
