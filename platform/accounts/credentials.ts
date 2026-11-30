import "server-only";
import { cookieName as adminCookieName, createSession, equal, lifetime as adminLifetime, sameOrigin } from "@/lib/auth";
import {
  accountTable, countAttempt, createAccountSession, forgetAttempts, json, logFailure, missing, onCentralHost, originOf, schemaMissing, tooMany,
} from "./core";
import { roleOf, SESSION_SECONDS, sessionCookie } from "./index";
import { hashPassword, MAX_PASSWORD, passwordProblem, verifyPassword } from "./password";

// Registering and signing in with email and password, from /ingresar (docs/ROADMAP.md, C1). Both answer JSON; the page then goes to /ingresar
// again, which sends each person where their role says. Same origin, the panel's host and a limit of attempts, like the panel's own route.

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/;
const tooManyAnswer = () => json({ error: "Demasiados intentos. Volvé a intentar en 15 minutos." }, 429);

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > 4096) throw new Error("too big");
  const body = await request.json() as Record<string, unknown>;
  return typeof body === "object" && body !== null ? body : {};
}

const addressOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";

/** The panel's session for an administrator, set from this same-site request, so it comes along from here on. */
const panelCookie = (secure: boolean) =>
  `${adminCookieName}=${createSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${adminLifetime}${secure ? "; Secure" : ""}`;

function guard(request: Request) {
  const { host } = originOf(request);
  if (!onCentralHost(host) || !sameOrigin(request)) return json({ error: "Origen no permitido." }, 403);
  return null;
}

/**
 * POST /api/cuenta/registro { name, email, password }: a new account with its own password, signed in at once. An email that already has an
 * account is refused (also the administrators', created by hand): registering can never take over someone's account.
 */
export async function register(request: Request) {
  const refused = guard(request);
  if (refused) return refused;
  const { secure } = originOf(request);
  let body: Record<string, unknown>;
  try { body = await readBody(request); } catch { return json({ error: "Solicitud inválida." }, 400); }
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!name || name.length > 80) return json({ error: "Escribí tu nombre (hasta 80 caracteres)." }, 400);
  if (email.length > 254 || !EMAIL.test(email)) return json({ error: "Revisá el correo." }, 400);
  const problem = passwordProblem(password);
  if (problem) return json({ error: problem }, 400);
  const address = `register:${addressOf(request)}`;
  if (tooMany(address)) return tooManyAnswer();
  countAttempt(address);
  try {
    const [created] = await accountTable("on_conflict=email", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ email, name, password_hash: await hashPassword(password) }),
    });
    if (!created) return json({ error: "Ya hay una cuenta con ese correo. Ingresá con tu contraseña o con Google." }, 409);
    const token = await createAccountSession(created.id);
    return json({ ok: true }, 201, [sessionCookie(token, SESSION_SECONDS, secure)]);
  } catch (error) {
    if (schemaMissing(error)) return json({ error: missing }, 503);
    logFailure("register", error);
    return json({ error: "No se pudo crear la cuenta. Probá de nuevo en un rato." }, 500);
  }
}

/**
 * POST /api/cuenta/clave { email, password }: signs in with the account's own password. An administrator created by hand, without a password of
 * their own yet, uses the panel's (ANKORA_ADMIN_PASSWORD). An administrator also gets the panel's session. The answer never tells whether the
 * email exists.
 */
export async function signInWithPassword(request: Request) {
  const refused = guard(request);
  if (refused) return refused;
  const { secure } = originOf(request);
  let body: Record<string, unknown>;
  try { body = await readBody(request); } catch { return json({ error: "Solicitud inválida." }, 400); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password || email.length > 254 || password.length > MAX_PASSWORD) return json({ error: "Completá el correo y la contraseña." }, 400);
  if (tooMany(email) || tooMany("*")) return tooManyAnswer();
  const wrong = () => { countAttempt(email); countAttempt("*"); return json({ error: "El correo o la contraseña no son correctos." }, 401); };
  try {
    const [account] = await accountTable(`select=id,role,password_hash&email=eq.${encodeURIComponent(email)}&anonymized_at=is.null&limit=1`);
    if (!account) return wrong();
    const admin = roleOf(account.role) === "admin";
    const shared = process.env.ANKORA_ADMIN_PASSWORD;
    const valid = account.password_hash
      ? await verifyPassword(password, account.password_hash)
      : admin && Boolean(shared) && equal(password, shared ?? "");
    if (!valid) return wrong();
    forgetAttempts(email);
    const cookies = [sessionCookie(await createAccountSession(account.id), SESSION_SECONDS, secure)];
    if (admin && process.env.ANKORA_SESSION_SECRET) cookies.push(panelCookie(secure));
    return json({ ok: true }, 200, cookies);
  } catch (error) {
    if (schemaMissing(error)) return json({ error: missing }, 503);
    logFailure("password sign-in", error);
    return json({ error: "No se pudo ingresar. Probá de nuevo en un rato." }, 500);
  }
}
