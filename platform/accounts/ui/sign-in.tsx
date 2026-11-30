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
} from "../index";
import { currentAccount, isAdminAccount, signInTarget } from "../server";
import { AdminPassword } from "./admin-password";
import { OpenPanel } from "./open-panel";
import { notice, primaryButton, quietButton, secondaryButton } from "./buttons";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/**
 * /ingresar on the panel's host: the one place where everybody signs in, visitors and administrators, for every site (docs/ROADMAP.md, C1). Who
 * is already in goes on according to their role (signInRoute): an administrator to the panel, anyone else back where they came from.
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
  // After the password, the panel page the person was sent from, or the first site's.
  const afterPassword =
    target.startsWith("/") && target !== SIGN_IN_PATH && target !== "/"
      ? target
      : panelHome;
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
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-text"
                >
                  {(account.name || account.email).charAt(0).toUpperCase()}
                </span>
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
            <div className="mt-8 flex w-full flex-col gap-3">
              <a href={google} className={secondaryButton}>
                <GoogleMark />
                Continuar con Google
              </a>
              <div className="flex items-center gap-3 py-1 text-xs tracking-widest text-white/50 uppercase md:text-muted" aria-hidden="true">
                <span className="h-px flex-1 bg-white/15 md:bg-line" />o
                <span className="h-px flex-1 bg-white/15 md:bg-line" />
              </div>
              <AdminPassword next={afterPassword} />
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

/** Google's "G", in its own colours as its branding asks. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
