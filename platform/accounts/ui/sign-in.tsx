import { Blobatar } from "@blobatar/react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { isAdmin } from "@/platform/auth/server";
import { listSites } from "@/platform/sites/server";
import {
  GOOGLE_START_PATH,
  SIGN_IN_PATH,
  signInProblem,
  signInProblems,
  signInRoute,
  signsUp,
} from "../index";
import { currentAccount, isAdminAccount, signInTarget } from "../server";
import { OpenPanel } from "./open-panel";
import { notice, primaryButton, quietButton } from "./buttons";
import { WaysIn } from "./ways-in";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/**
 * /ingresar on the panel's host: the one place where everybody signs in, visitors and administrators, for every site (docs/ROADMAP.md, C1). Who
 * is already in goes on according to their role (signInRoute): an administrator to the panel, anyone else back where they came from. With
 * `?modo=registro` (the «Registrarse» buttons) it opens on the form to create an account.
 */
export async function SignIn({ searchParams }: Props) {
  const params = await searchParams;
  const [admin, account, target, sites] = await Promise.all([
    isAdmin(),
    currentAccount(),
    signInTarget(single(params.volver)),
    listSites(),
  ]);
  const problem = signInProblem(single(params.error));
  const panelHome = `/${sites[0]?.id ?? ""}`;
  const route = signInRoute({
    admin,
    account: Boolean(account),
    adminAccount: isAdminAccount(account),
    target,
    panelHome,
    notice: Boolean(problem),
  });
  if (route.kind === "redirect") redirect(route.to);
  if (route.kind === "open-panel")
    return (
      <OpenPanel
        href={`/api/cuenta/panel?${new URLSearchParams({ volver: route.to })}`}
      />
    );
  // After the email form, this page again: with the new session it sends the person where their role says.
  const after = target === SIGN_IN_PATH ? SIGN_IN_PATH : `${SIGN_IN_PATH}?${new URLSearchParams({ volver: target })}`;
  const google =
    target === SIGN_IN_PATH
      ? GOOGLE_START_PATH
      : `${GOOGLE_START_PATH}?${new URLSearchParams({ volver: target })}`;

  const firstName = account?.name.split(" ")[0];

  return (
    // Black from edge to edge. On a phone: the picture on top, fading into the black, and the form below it, light on dark. From md up: two
    // panels inside the black, the form on a light one and the picture beside it, filling the whole screen.
    <main className="flex min-h-dvh flex-col bg-ink text-white md:grid md:h-dvh md:grid-cols-2 md:gap-2 md:p-2">
      {/* The brand's picture: the mark carved in a geode of red and green crystal. Decorative, so it has no text for screen readers. */}
      <div className="relative h-[44dvh] shrink-0 overflow-hidden md:order-2 md:h-auto md:rounded-card">
        <Image
          src="/betaomega-auth.jpeg"
          alt=""
          fill
          priority
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover object-[50%_40%]"
        />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-b from-transparent via-ink/70 to-ink md:hidden" />
        <span className="absolute right-5 bottom-4 hidden font-mono text-xs tracking-widest text-white/80 drop-shadow md:block">
          BETAOMEGA
        </span>
      </div>

      <section className="relative -mt-20 flex flex-1 flex-col items-center gap-10 px-6 pb-8 md:mt-0 md:overflow-y-auto md:rounded-card md:bg-surface md:px-12 md:pt-12 md:text-ink">
        <div className="flex w-full max-w-xs flex-1 flex-col items-center justify-center text-center">
          <Image
            src="/betayomega-icon-192.png"
            alt="BetaOmega"
            width={52}
            height={52}
            priority
            className="rounded-field shadow-card"
          />
          <h1 className="mt-5 font-display text-4xl font-normal tracking-tight text-balance sm:text-5xl">
            {account ? `Hola${firstName ? `, ${firstName}` : ""}` : "Ingresá"}
          </h1>
          <p className="mt-3 text-white/70 text-pretty md:text-muted">
            {account
              ? "Ya podés usar todas nuestras apps con esta cuenta."
              : "Te registras una vez y para todas nuestras apps."}
          </p>

          {(route.notice === "no-panel" || problem) && (
            <p role={problem ? "alert" : "status"} className={`mt-6 ${notice}`}>
              {problem ? signInProblems[problem] : "Esta cuenta no administra los sitios."}
            </p>
          )}

          {account ? (
            <div className="mt-8 flex w-full flex-col gap-3">
              <div className="flex items-center gap-3 rounded-field border border-white/10 bg-white/10 px-3 py-2.5 text-left md:border-line md:bg-bg">
                {/* The person's picture, the same blobatar as on the start page and the profile (app/central/avatar.tsx). */}
                <Blobatar name={account.email} size={36} background="circle" alt="" className="block shrink-0" />
                <span className="grid min-w-0">
                  <span className="truncate font-medium">{account.name || account.email}</span>
                  {account.name && <span className="truncate text-sm text-white/60 md:text-muted">{account.email}</span>}
                </span>
              </div>
              <a href="/" className={primaryButton}>
                Ver todas las apps
              </a>
              <form action="/api/cuenta/salir" method="post">
                <button type="submit" className={quietButton}>
                  Salir
                </button>
              </form>
            </div>
          ) : (
            <div className="mt-8 w-full">
              <WaysIn googleHref={google} after={after} signUp={signsUp(single(params.modo))} />
            </div>
          )}
        </div>

        <p className="max-w-xs text-center text-xs text-white/50 text-pretty md:text-muted">
          Usamos tu nombre y tu correo solo para reconocerte en nuestras apps.
        </p>
      </section>
    </main>
  );
}
