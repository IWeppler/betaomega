import { LayoutDashboard, LogOut } from "lucide-react";
import Image from "next/image";
import { PROFILE_PATH, SIGN_IN_PATH, SIGN_UP_PATH } from "@/platform/accounts";
import { isAdminAccount, type Account } from "@/platform/accounts/server";
import { Avatar } from "./avatar";
import { outlinedButton, solidButton } from "./buttons";
import { stepButton } from "./motion";

// The bar on top of the central host's pages: the start page, the profile and each app's page in it. Signed out, «Ingresar» and «Registrarse»;
// signed in, the person's picture (their profile) and, for an administrator's account, «Ir al panel» (/ingresar, which opens the panel for them).
// On the profile itself (`onProfile`) «Salir» takes the picture's place: the page already shows the picture, large, beside the name.

export function TopBar({ account, onProfile = false }: { account: Account | null; onProfile?: boolean }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <a href="/" className="flex items-center gap-2 font-semibold tracking-tight">
        <Image src="/betayomega-icon-192.png" alt="" width={28} height={28} className="rounded-field" />
        BetaOmega
      </a>
      {account ? (
        <nav aria-label="Tu cuenta" className="flex items-center gap-3">
          {isAdminAccount(account) && (
            <a href={SIGN_IN_PATH} className={outlinedButton}>
              <LayoutDashboard size={16} aria-hidden="true" />
              Ir al panel
            </a>
          )}
          {onProfile ? (
            <form action="/api/cuenta/salir" method="post">
              <button type="submit" className={outlinedButton}>
                <LogOut size={16} aria-hidden="true" />
                Salir
              </button>
            </form>
          ) : (
            <a href={PROFILE_PATH} aria-label={`Tu perfil (${account.name || account.email})`} title="Tu perfil"
              className={`grid size-11 place-items-center rounded-full ring-1 ring-line hover:ring-2 hover:ring-accent ${stepButton}`}>
              <Avatar account={account} size={44} />
            </a>
          )}
        </nav>
      ) : (
        <nav aria-label="Tu cuenta" className="flex items-center gap-2">
          <a href={SIGN_IN_PATH} className={outlinedButton}>Ingresar</a>
          <a href={SIGN_UP_PATH} className={solidButton}>
            Registrarse
          </a>
        </nav>
      )}
    </header>
  );
}

/** The first word of the name, for the greeting; empty without a name. */
export const firstNameOf = (account: Pick<Account, "name">) => account.name.trim().split(/\s+/)[0] ?? "";
