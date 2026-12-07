import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieName as adminCookieName, createSession, equal, lifetime as adminLifetime, sameOrigin } from "@/lib/auth";
import { MissingTableError, rpc } from "@/platform/db";
import {
  accountOfToken, accountTable, cookieOf, createAccountSession, logFailure, onCentralHost, originOf, redirect, revokeAccountSessions, revokeToken, siteHosts,
  type Account,
} from "./core";
import {
  ACCOUNT_COOKIE, GOOGLE_CALLBACK_PATH, GOOGLE_COOKIE, GOOGLE_COOKIE_SECONDS, googleAuthorizationUrl, googleCookieValue, googleProfile,
  handoffPath, isPanelPath, readGoogleCookie, returnTarget, SESSION_SECONDS, sessionCookie, SIGN_IN_PATH, type SignInProblem,
} from "./index";

// Visitors' accounts on the server (docs/ROADMAP.md, C1–C2): the central session on the panel's host, Google, the panel for administrators and
// signing out. Registering and passwords are in credentials.ts; the sites' own sessions, in site-session.ts. Nothing sets a cookie on another host.

export type { Account } from "./core";
export { register, signInWithPassword } from "./credentials";
export { confirmAdult, issueHandoff, redeemHandoff, siteAccountOf, siteMe } from "./site-session";

const FETCH_TIMEOUT_MS = 10_000;

function googleApp() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function googleCookie(value: string, maxAge: number, secure: boolean) {
  // The path is the start's, which also covers the return below it.
  return `${GOOGLE_COOKIE}=${value}; Path=/api/cuenta/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

/** Back to the sign-in page with a notice, keeping where the person wanted to go so trying again still returns there. */
function backToSignIn(origin: string, problem: SignInProblem, target: string, setCookies: string[] = []) {
  const params = new URLSearchParams({ error: problem });
  if (target !== SIGN_IN_PATH) params.set("volver", target);
  return redirect(`${origin}${SIGN_IN_PATH}?${params}`, setCookies);
}

/** For pages on the central host: who is signed in. Without the tables (schema.sql not run yet) nobody is, and the page still renders. */
export async function currentAccount(): Promise<Account | null> {
  try {
    return await accountOfToken((await cookies()).get(ACCOUNT_COOKIE)?.value);
  } catch (error) {
    if (!(error instanceof MissingTableError)) logFailure("session lookup", error);
    return null;
  }
}

/** Whether this account may open the panel: its role in the database, read again with every request. */
export const isAdminAccount = (account: Account | null) => account?.role === "admin";

/** Where a sign-in sends the person, checked against the active sites. */
export async function signInTarget(volver: string | undefined) {
  return returnTarget(volver, await siteHosts());
}

/** GET /api/cuenta/google?volver=…: leaves for Google. Only on the central host, which is where the session cookie has to land. */
export async function startGoogleSignIn(request: Request) {
  const { origin, host, secure } = originOf(request);
  if (!onCentralHost(host)) return new Response("No encontrado", { status: 404 });
  const target = await signInTarget(new URL(request.url).searchParams.get("volver") ?? undefined);
  const app = googleApp();
  if (!app) return backToSignIn(origin, "configuracion", target);
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const location = googleAuthorizationUrl({ clientId: app.clientId, redirectUri: `${origin}${GOOGLE_CALLBACK_PATH}`, state, challenge });
  return redirect(location, [googleCookie(googleCookieValue(state, verifier, target), GOOGLE_COOKIE_SECONDS, secure)]);
}

async function googleJson(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`google ${new URL(url).pathname} ${response.status}`);
  return response.json() as Promise<unknown>;
}

/** GET /api/cuenta/google/vuelta: Google sends the browser back with `code` and `state`, or `error` when the person did not continue. */
export async function finishGoogleSignIn(request: Request) {
  const { origin, host, secure } = originOf(request);
  if (!onCentralHost(host)) return new Response("No encontrado", { status: 404 });
  const clear = googleCookie("", 0, secure);
  const params = new URL(request.url).searchParams;
  const started = readGoogleCookie(cookieOf(request, GOOGLE_COOKIE));
  // The destination is checked again: a site may have been deactivated in the meantime.
  const target = started ? await signInTarget(started.target) : SIGN_IN_PATH;
  // Without the start's state, the answer could be someone else's sign-in sent in a crafted link: it is refused.
  if (!started || !equal(started.state, params.get("state") ?? "")) {
    console.error(`[accounts] google return without a matching start: ${started ? "state differs" : "no start cookie"}`);
    return backToSignIn(origin, "google", target, [clear]);
  }
  const code = params.get("code");
  if (!code || params.get("error")) return backToSignIn(origin, "cancelado", target, [clear]);
  const app = googleApp();
  if (!app) return backToSignIn(origin, "configuracion", target, [clear]);
  try {
    const tokens = await googleJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: `${origin}${GOOGLE_CALLBACK_PATH}`,
        grant_type: "authorization_code", code_verifier: started.verifier,
      }),
    }) as { access_token?: unknown };
    if (typeof tokens.access_token !== "string") throw new Error("google token answer without access_token");
    const profile = googleProfile(await googleJson("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }));
    if (!profile) throw new Error("google profile without a verified email");
    const accountId = await rpc<string>("account_sign_in_google", { p_sub: profile.sub, p_email: profile.email, p_name: profile.name });
    await savePicture(accountId, profile.picture);
    const token = await createAccountSession(accountId);
    // Back through /ingresar, which sends each role where it goes (and a site through the handoff).
    const location = target.startsWith("/") ? `${origin}${SIGN_IN_PATH}?${new URLSearchParams({ volver: target })}` : `${origin}${handoffPath(target)}`;
    return redirect(location, [clear, sessionCookie(token, SESSION_SECONDS, secure)]);
  } catch (error) {
    // Never the code, the tokens or the email: only what failed.
    logFailure("google sign-in", error);
    return backToSignIn(origin, "google", target, [clear]);
  }
}

/**
 * Ends this browser's account session from a route that already checked the origin (the panel's "Salir"). Without it, an administrator who left
 * the panel would be let back in at once by /ingresar, which opens the panel for an administrator's account.
 */
export async function endAccountSession() {
  const store = await cookies();
  await revokeToken(store.get(ACCOUNT_COOKIE)?.value);
  store.delete(ACCOUNT_COOKIE);
}

/** POST /api/cuenta/salir: signs the person out everywhere: the account on every site, and the panel in this browser. */
export async function signOut(request: Request) {
  const { origin, host, secure } = originOf(request);
  if (!onCentralHost(host) || !sameOrigin(request)) return new Response("No permitido", { status: 403 });
  const token = cookieOf(request, ACCOUNT_COOKIE);
  const account = await accountOfToken(token).catch(() => null);
  if (account) await revokeAccountSessions(account.id);
  else await revokeToken(token);
  const endPanel = `${adminCookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
  return redirect(`${origin}${SIGN_IN_PATH}`, [sessionCookie("", 0, secure), endPanel]);
}

/**
 * GET /api/cuenta/panel?volver=/<site>/…: opens the panel's session for an administrator's account, and goes there. The panel's cookie is
 * SameSite=Strict, so it only comes along on a navigation that started on this host: /ingresar starts this one from the browser itself, never
 * as the end of the redirects that come back from Google. Without an administrator's account it goes back to /ingresar.
 */
export async function openPanel(request: Request) {
  const { origin, host, secure } = originOf(request);
  if (!onCentralHost(host)) return new Response("No encontrado", { status: 404 });
  const account = await accountOfToken(cookieOf(request, ACCOUNT_COOKIE)).catch(() => null);
  if (!isAdminAccount(account) || !process.env.ANKORA_SESSION_SECRET) return redirect(`${origin}${SIGN_IN_PATH}`);
  const volver = new URL(request.url).searchParams.get("volver") ?? "";
  // Only a path of the panel: this cannot be used to send anyone elsewhere. Without one, /ingresar picks the first site's panel.
  const to = isPanelPath(volver) && !volver.startsWith("//") && !/[\s\\]/.test(volver) ? volver : SIGN_IN_PATH;
  const panel = `${adminCookieName}=${createSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${adminLifetime}${secure ? "; Secure" : ""}`;
  return redirect(`${origin}${to}`, [panel]);
}

/**
 * Keeps the person's Google photo on the account, for the sites' person icon; refreshed at every Google sign-in. Never blocks the sign-in: a
 * failure (the column not created yet, for one) only leaves the initial in its place.
 */
async function savePicture(accountId: string, picture: string | null) {
  try {
    await accountTable(`id=eq.${accountId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ picture }) });
  } catch (error) { logFailure("google picture", error); }
}
