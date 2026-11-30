import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieName as adminCookieName, createSession, equal, lifetime as adminLifetime, sameOrigin } from "@/lib/auth";
import { defaultPanelHosts, isPanelHost } from "@/lib/sites";
import { MissingTableError, panelTable, rpc } from "@/platform/db";
import { listSites } from "@/platform/sites/server";
import {
  ACCOUNT_COOKIE, GOOGLE_CALLBACK_PATH, isPanelPath, GOOGLE_COOKIE, GOOGLE_COOKIE_SECONDS, SESSION_SECONDS, SIGN_IN_PATH, TOKEN, googleAuthorizationUrl,
  googleCookieValue, googleProfile, readGoogleCookie, returnTarget, roleOf, sessionCookie, sessionExpiry, type AccountRole, type SignInProblem,
} from "./index";

// Visitors' accounts on the server (docs/ROADMAP.md, C1): the central session on the panel's host and signing in with Google. The sites receive the
// account later through a one-time handoff (C2); nothing here sets a cookie on another host.

const missing = "Faltan las tablas de cuentas: corré supabase/schema.sql.";
const FETCH_TIMEOUT_MS = 10_000;

export type Account = { id: string; email: string; name: string; role: AccountRole };

type SessionRow = { id: string; accounts: { id: string; email: string; name: string; role?: unknown; anonymized_at: string | null } | null };

const sessionTable = panelTable<SessionRow>("account_sessions", missing);

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** The address the browser reached, behind Vercel's proxy too. */
function originOf(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return { origin: `${protocol}://${host}`, host, secure: protocol === "https" };
}

const onCentralHost = (host: string) => isPanelHost(host, process.env.PANEL_HOSTS || defaultPanelHosts);

/** The hosts a sign-in may return to: those of the active sites. */
async function siteHosts() {
  return (await listSites()).flatMap(site => site.domains);
}

function googleApp() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

const cookieOf = (request: Request, name: string) =>
  request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);

function googleCookie(value: string, maxAge: number, secure: boolean) {
  // The path is the start's, which also covers the return below it.
  return `${GOOGLE_COOKIE}=${value}; Path=/api/cuenta/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function redirect(location: string, setCookies: string[] = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

/** Back to the sign-in page with a notice, keeping where the person wanted to go so trying again still returns there. */
function backToSignIn(origin: string, problem: SignInProblem, target: string, setCookies: string[] = []) {
  const params = new URLSearchParams({ error: problem });
  if (target !== SIGN_IN_PATH) params.set("volver", target);
  return redirect(`${origin}${SIGN_IN_PATH}?${params}`, setCookies);
}

/** The account a session token belongs to, or null when the session does not exist, ended or expired, or the account was erased. */
async function accountOfToken(token: string | undefined): Promise<Account | null> {
  if (!token || !TOKEN.test(token)) return null;
  const now = encodeURIComponent(new Date().toISOString());
  const [row] = await sessionTable(
    `select=id,accounts(id,email,name,role,anonymized_at)&token_hash=eq.${hash(token)}&site_id=is.null&revoked_at=is.null&expires_at=gt.${now}&limit=1`,
  );
  const account = row?.accounts;
  return account && !account.anonymized_at ? { id: account.id, email: account.email, name: account.name, role: roleOf(account.role) } : null;
}

/** Opens a central session for the account and returns its token, for the cookie. Only the token's hash is stored. */
async function createCentralSession(accountId: string) {
  const token = randomBytes(32).toString("base64url");
  await sessionTable("", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ account_id: accountId, token_hash: hash(token), expires_at: sessionExpiry(Date.now()) }),
  });
  return token;
}

/** For pages on the central host: who is signed in. Without the tables (schema.sql not run yet) nobody is, and the page still renders. */
export async function currentAccount(): Promise<Account | null> {
  try {
    return await accountOfToken((await cookies()).get(ACCOUNT_COOKIE)?.value);
  } catch (error) {
    if (!(error instanceof MissingTableError)) console.error("[accounts] session lookup failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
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
    const token = await createCentralSession(accountId);
    const location = target.startsWith("/") ? `${origin}${target}` : target;
    return redirect(location, [clear, sessionCookie(token, SESSION_SECONDS, secure)]);
  } catch (error) {
    // Never the code, the tokens or the email: only what failed.
    console.error("[accounts] google sign-in failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return backToSignIn(origin, "google", target, [clear]);
  }
}

/** Marks this browser's central session as ended. Its cookie is removed by the caller, even if the row could not be marked. */
async function revokeToken(token: string | undefined) {
  if (!token || !TOKEN.test(token)) return;
  try {
    await sessionTable(`token_hash=eq.${hash(token)}&revoked_at=is.null`, {
      method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ revoked_at: new Date().toISOString() }),
    });
  } catch (error) {
    console.error("[accounts] sign-out failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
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

/** POST /api/cuenta/salir: ends this browser's session, the account's and the panel's. Ending it on every site at once arrives with C2. */
export async function signOut(request: Request) {
  const { origin, host, secure } = originOf(request);
  if (!onCentralHost(host) || !sameOrigin(request)) return new Response("No permitido", { status: 403 });
  await revokeToken(cookieOf(request, ACCOUNT_COOKIE));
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

type AdminRow = { id: string };
const accountTable = panelTable<AdminRow>("accounts", missing);

// Attempts of the email and password sign-in, per email and in total, in this server's memory (like /api/session): enough to slow down guessing.
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 10;
const LOCK_MS = 15 * 60_000;

function tooMany(key: string, now: number) {
  const attempt = attempts.get(key);
  return Boolean(attempt && attempt.until > now && attempt.count >= MAX_ATTEMPTS);
}
function countFailure(key: string, now: number) {
  const attempt = attempts.get(key);
  const live = attempt && attempt.until > now;
  attempts.set(key, { count: live ? attempt.count + 1 : 1, until: live ? attempt.until : now + LOCK_MS });
}

const json = (body: unknown, status: number, setCookies: string[] = []) => {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
};

/**
 * POST /api/cuenta/clave { email, password }: an administrator signs in with their email and the panel's password. The email has to be an
 * account with role admin, so the panel knows who came in; the password is still the shared one (ANKORA_ADMIN_PASSWORD) until each person has
 * their own. It opens both sessions, the account's and the panel's; the request comes from /ingresar itself, so the panel's Strict cookie is set
 * and sent from here on. The answer never tells whether the email exists.
 */
export async function signInWithPassword(request: Request) {
  const { host, secure } = originOf(request);
  if (!onCentralHost(host) || !sameOrigin(request)) return json({ error: "Origen no permitido." }, 403);
  const expected = process.env.ANKORA_ADMIN_PASSWORD;
  if (!expected || !process.env.ANKORA_SESSION_SECRET) return json({ error: "El ingreso con contraseña no está configurado en el servidor." }, 503);
  let email: unknown;
  let password: unknown;
  try {
    if (Number(request.headers.get("content-length")) > 4096) throw new Error("too big");
    ({ email, password } = await request.json() as { email?: unknown; password?: unknown });
  } catch { return json({ error: "Solicitud inválida." }, 400); }
  if (typeof email !== "string" || typeof password !== "string" || email.length > 254 || password.length > 512) return json({ error: "Completá el correo y la contraseña." }, 400);
  const clean = email.trim().toLowerCase();
  const now = Date.now();
  if (tooMany(clean, now) || tooMany("*", now)) return json({ error: "Demasiados intentos. Volvé a intentar en 15 minutos." }, 429);
  const wrong = () => { countFailure(clean, now); countFailure("*", now); return json({ error: "El correo o la contraseña no son correctos." }, 401); };
  if (!equal(password, expected)) return wrong();
  try {
    const [admin] = await accountTable(`select=id&email=eq.${encodeURIComponent(clean)}&role=eq.admin&anonymized_at=is.null&limit=1`);
    if (!admin) return wrong();
    attempts.delete(clean);
    const token = await createCentralSession(admin.id);
    const panel = `${adminCookieName}=${createSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${adminLifetime}${secure ? "; Secure" : ""}`;
    return json({ ok: true }, 200, [sessionCookie(token, SESSION_SECONDS, secure), panel]);
  } catch (error) {
    if (error instanceof MissingTableError) return json({ error: "Faltan las tablas de cuentas: corré supabase/schema.sql." }, 503);
    console.error("[accounts] password sign-in failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return json({ error: "No se pudo ingresar. Probá de nuevo en un rato." }, 500);
  }
}
