// Visitors' accounts, one for every public site (docs/ROADMAP.md, phases C1–C4). Pure and client-safe: names, lifetimes, where a sign-in may send the
// person back to, and the checks on what Google answers. The effects (cookies, the database, Google) live in server.ts.

/** The central session's cookie, on the panel's host only. Never with `Domain=`: the sites get their own cookie through a one-time handoff (C2). */
export const ACCOUNT_COOKIE = "bo_account";
/** A session lasts half a year. */
export const SESSION_SECONDS = 180 * 24 * 3_600;

export const SIGN_IN_PATH = "/ingresar";
/** A visitor's page on the panel's host: their account and a summary card for each site where they did something. */
export const PROFILE_PATH = "/perfil";
/** The detail of what a person did on one site (their votes, later their bookings or recipes), under the profile. */
export const profileSitePath = (siteId: string) => `${PROFILE_PATH}/${encodeURIComponent(siteId)}`;
/** The sign-in opened on the form to create an account, for the «Registrarse» buttons. */
export const SIGN_UP_PATH = `${SIGN_IN_PATH}?modo=registro`;
/** Whether /ingresar opens on the form to create an account (`?modo=registro`) or on the ways in. */
export const signsUp = (modo: string | null | undefined) => modo === "registro";
/** On the panel's host: issues the one-time code that carries the account to a site (C2). */
export const HANDOFF_PATH = "/api/cuenta/traspaso";
/** On a site's host: turns that code into the site's own session. */
export const REDEEM_PATH = "/api/cuenta/canje";
/** A site's own session cookie, on that site's host only. */
export const SITE_COOKIE = "bo_site";
/** How long a handoff code lasts: the browser uses it at once, on the next redirect. */
export const HANDOFF_SECONDS = 60;
export const GOOGLE_START_PATH = "/api/cuenta/google";
/** The one return address registered in Google, for every site: it has to match exactly, so it does not change. */
export const GOOGLE_CALLBACK_PATH = "/api/cuenta/google/vuelta";
/** The start's state, PKCE verifier and destination. Its path covers only the start and the return. */
export const GOOGLE_COOKIE = "bo_google";
/** Google's code is short-lived; ten minutes is plenty to choose an account. */
export const GOOGLE_COOKIE_SECONDS = 600;

/** 256 random bits in base64url: the session token and the OAuth state. */
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9_-]{64}$/;

const MAX_TARGET = 1_000;

/**
 * Where to send the person after signing in. `volver` comes from a link anyone can build, so it is trusted only when it is a path of the central host
 * or an address on the host of an active site (`siteHosts`, lowercase and without port). Anything else ends on the sign-in page, so the sign-in can
 * never be used to send someone to another place.
 */
export function returnTarget(volver: string | null | undefined, siteHosts: readonly string[]): string {
  if (!volver || volver.length > MAX_TARGET || /[\s\\]/.test(volver)) return SIGN_IN_PATH;
  // "//host" and "/\host" are addresses of another host for the browser, not paths.
  if (volver.startsWith("/")) return volver.startsWith("//") ? SIGN_IN_PATH : volver;
  let url: URL;
  try { url = new URL(volver); } catch { return SIGN_IN_PATH; }
  const local = url.hostname.endsWith(".localhost");
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return SIGN_IN_PATH;
  if (url.username || url.password || !siteHosts.includes(url.hostname.toLowerCase())) return SIGN_IN_PATH;
  return `${url.origin}${url.pathname}${url.search}${url.hash}`;
}

/** The session cookie, or its removal with `maxAge` 0. `Secure` only over https, so it also works on panel.localhost. */
export function sessionCookie(value: string, maxAge: number, secure: boolean) {
  return `${ACCOUNT_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export const sessionExpiry = (now: number) => new Date(now + SESSION_SECONDS * 1_000).toISOString();

// Signing in with Google (OpenID Connect, authorization code with PKCE). The profile is read from the userinfo endpoint with the access token, over
// TLS and straight from Google, so there is no ID token to verify and no nonce to keep.

/** Where the sign-in page sends the person to choose their Google account. */
export function googleAuthorizationUrl({ clientId, redirectUri, state, challenge }: { clientId: string; redirectUri: string; state: string; challenge: string }) {
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "openid email profile",
    state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** `<state>.<verifier>.<destination>`: the first two are base64url without dots and the destination is URL-encoded, so the dots split it safely. */
export const googleCookieValue = (state: string, verifier: string, target: string) => `${state}.${verifier}.${encodeURIComponent(target)}`;

export function readGoogleCookie(value: string | undefined): { state: string; verifier: string; target: string } | null {
  const match = value?.match(/^([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{64})\.(.+)$/);
  if (!match || !VERIFIER.test(match[2])) return null;
  try { return { state: match[1], verifier: match[2], target: decodeURIComponent(match[3]) }; } catch { return null; }
}

/** `picture`: the address of the person's Google photo, only when it is one of Google's own (else null). */
export type GoogleProfile = { sub: string; email: string; name: string; picture: string | null };

/** A Google profile photo's address: https, on googleusercontent.com, short. Anything else is not shown. */
export const googlePicture = (value: unknown) =>
  typeof value === "string" && value.length <= 500 && /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\/[^\s"'<>]+$/.test(value) ? value : null;

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/;

/**
 * What the userinfo endpoint answers, checked. Null without a verified email: the account is found by its email too, so an unverified one could
 * take over the account of whoever owns that address.
 */
export function googleProfile(raw: unknown): GoogleProfile | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { sub, email, email_verified: verified, name, picture } = raw as Record<string, unknown>;
  if (typeof sub !== "string" || !/^[\w-]{1,255}$/.test(sub)) return null;
  if (verified !== true || typeof email !== "string" || email.length > 254 || !EMAIL.test(email)) return null;
  return { sub, email: email.toLowerCase(), name: typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, 80) : "", picture: googlePicture(picture) };
}

/** Why the sign-in page shows a notice. The values travel in its address (`?error=`), so they are a closed list. */
export type SignInProblem = "cancelado" | "google" | "configuracion";

export const signInProblems: Record<SignInProblem, string> = {
  cancelado: "No se completó el ingreso con Google. Probá de nuevo cuando quieras.",
  google: "No pudimos ingresar con Google. Probá de nuevo en un rato.",
  configuracion: "El ingreso con Google todavía no está disponible.",
};

export const signInProblem = (value: string | undefined): SignInProblem | null =>
  value && Object.hasOwn(signInProblems, value) ? value as SignInProblem : null;

// Roles. An account is a visitor or an administrator (`accounts.role`, set in the database until the operators of P1–P5); the panel's password
// still works beside it. /ingresar sends each person where their role says: the panel, the site they came from, or their account.

export type AccountRole = "visitor" | "admin";
/** Anything but "admin" is a visitor: an unknown value never opens the panel. */
export const roleOf = (value: unknown): AccountRole => (value === "admin" ? "admin" : "visitor");

/** A path of the panel on the central host: relative, and neither the start page ("/", the apps), the sign-in page nor the profile and its pages. */
const centralPages = [SIGN_IN_PATH, PROFILE_PATH];
export const isPanelPath = (target: string) =>
  target.startsWith("/") && target !== "/" && !centralPages.some(page => target === page || target.startsWith(`${page}?`) || target.startsWith(`${page}/`));

/** The way to a site for someone signed in: through the handoff, which gives that site its own session. */
export const handoffPath = (siteAddress: string) => `${HANDOFF_PATH}?${new URLSearchParams({ volver: siteAddress })}`;

/** A path on the same host to go back to, or "/" for anything that could lead elsewhere ("//host", a backslash, spaces, a full address). */
export const safeLocalPath = (value: string | null | undefined) =>
  value && value.length <= MAX_TARGET && value.startsWith("/") && !value.startsWith("//") && !/[\s\\]/.test(value) ? value : "/";

/**
 * The panel's host as seen from a site's host, for the links to sign in and to the profile. Locally (a .localhost site) it is panel.localhost on
 * the same port; otherwise the first configured panel host that is not local, over https.
 */
export function centralOriginFor(requestHost: string, panelHosts: string) {
  const [hostname, port] = requestHost.toLowerCase().split(":");
  const hosts = panelHosts.split(",").map(host => host.trim().toLowerCase()).filter(Boolean);
  if (hostname.endsWith(".localhost") || hostname === "localhost") {
    // Plain "localhost" counts too: Google refuses redirects to *.localhost, so testing its sign-in locally needs PANEL_HOSTS with localhost.
    const local = hosts.find(host => host === "localhost" || host.endsWith(".localhost")) ?? "panel.localhost";
    return `http://${local}${port ? `:${port}` : ""}`;
  }
  return `https://${hosts.find(host => !host.endsWith(".localhost")) ?? "betayomega.vercel.app"}`;
}

export type SignInRoute =
  | { kind: "redirect"; to: string }
  /** An account that may open the panel but has no panel session yet: the browser itself has to ask for one (see server.ts, openPanel). */
  | { kind: "open-panel"; to: string }
  | { kind: "show"; notice?: "no-panel" };

/**
 * Where /ingresar sends someone. `target` is already checked (returnTarget); `panelHome` is the first site's panel. With a notice in the address,
 * the page is shown so it can be read. An administrator goes to the panel, or back to the central host page they came from; anyone else goes back
 * to the site or page they came from. A person without access to the panel who was sent here from it sees their account with a notice, never a
 * redirect back to the panel, which would send them here again.
 */
export function signInRoute({ admin, account, adminAccount, target, panelHome, notice }: {
  admin: boolean; account: boolean; adminAccount: boolean; target: string; panelHome: string; notice: boolean;
}): SignInRoute {
  if (notice) return { kind: "show" };
  const local = target.startsWith("/");
  const toPanel = target === SIGN_IN_PATH ? panelHome : target;
  if (admin && local) return { kind: "redirect", to: toPanel };
  if (adminAccount && local) return { kind: "open-panel", to: toPanel };
  if (!account) return { kind: "show" };
  if (isPanelPath(target)) return { kind: "show", notice: "no-panel" };
  // A site gets the account through the handoff; with nowhere to go, a visitor lands on their profile.
  if (!local) return { kind: "redirect", to: handoffPath(target) };
  return { kind: "redirect", to: target === SIGN_IN_PATH ? PROFILE_PATH : target };
}
