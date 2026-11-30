import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { defaultPanelHosts, isPanelHost, normalizeHost } from "@/lib/sites";
import { MissingTableError, panelTable } from "@/platform/db";
import { listSites } from "@/platform/sites/server";
import { roleOf, sessionExpiry, TOKEN, type AccountRole } from "./index";

// What the account routes share (docs/ROADMAP.md, C1–C2): sessions in the database, the request's own address, cookies and answers. Internal to
// platform/accounts: the rest of the code goes through server.ts.

export const missing = "Faltan las tablas de cuentas: corré supabase/schema.sql.";

export type Account = { id: string; email: string; name: string; role: AccountRole; adult: boolean };

type AccountColumns = { id: string; email: string; name: string; role?: unknown; adult_at?: string | null; anonymized_at: string | null };
type SessionRow = { id: string; account_id: string; accounts: AccountColumns | null };

export const sessionTable = panelTable<SessionRow>("account_sessions", missing);
export const accountTable = panelTable<AccountColumns & { password_hash?: string | null }>("accounts", missing);

export const hash = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
const nowParam = () => encodeURIComponent(new Date().toISOString());

/** The address the browser reached, behind Vercel's proxy too. */
export function originOf(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return { origin: `${protocol}://${host}`, host, secure: protocol === "https" };
}

export const panelHosts = () => process.env.PANEL_HOSTS || defaultPanelHosts;
export const onCentralHost = (host: string) => isPanelHost(host, panelHosts());

/** The active site a host belongs to, exactly: an unknown host is no site (unlike the proxy, which falls back to a default one). */
export async function siteOfHost(host: string) {
  const name = normalizeHost(host);
  return (await listSites()).find(site => site.domains.includes(name)) ?? null;
}

/** The hosts a sign-in may return to: those of the active sites. */
export async function siteHosts() {
  return (await listSites()).flatMap(site => site.domains);
}

export const cookieOf = (request: Request, name: string) =>
  request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);

export function redirect(location: string, setCookies: string[] = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export function json(body: unknown, status: number, setCookies: string[] = []) {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

/**
 * Whether the database lacks a table or a column of the accounts (schema.sql not run since they were added): PostgREST answers PGRST204 for an
 * unknown column and PGRST205 for an unknown table. The person gets "corré schema.sql" instead of a generic failure.
 */
export const schemaMissing = (error: unknown) =>
  error instanceof MissingTableError || (error instanceof Error && /PGRST20[45]/.test(error.message));

export const logFailure = (what: string, error: unknown) =>
  console.error(`[accounts] ${what} failed:`, error instanceof Error ? error.message.slice(0, 200) : "error");

const toAccount = (row: AccountColumns): Account =>
  ({ id: row.id, email: row.email, name: row.name, role: roleOf(row.role), adult: Boolean(row.adult_at) });

/**
 * The account a session token belongs to, or null when the session does not exist, ended or expired, or the account was erased. `siteId` null is
 * the central session; a site's id, that site's own session, so a site's cookie never works on another site or as the central one.
 */
export async function accountOfToken(token: string | undefined, siteId: string | null = null): Promise<Account | null> {
  if (!token || !TOKEN.test(token)) return null;
  const site = siteId === null ? "site_id=is.null" : `site_id=eq.${encodeURIComponent(siteId)}`;
  const [row] = await sessionTable(
    `select=id,account_id,accounts(id,email,name,role,adult_at,anonymized_at)&token_hash=eq.${hash(token)}&${site}&revoked_at=is.null&expires_at=gt.${nowParam()}&limit=1`,
  );
  const account = row?.accounts;
  return account && !account.anonymized_at ? toAccount(account) : null;
}

/** Opens a session (central with `siteId` null, else that site's) and returns its token, for the cookie. Only the token's hash is stored. */
export async function createAccountSession(accountId: string, siteId: string | null = null) {
  const token = newToken();
  await sessionTable("", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ account_id: accountId, site_id: siteId, token_hash: hash(token), expires_at: sessionExpiry(Date.now()) }),
  });
  return token;
}

const revoked = () => JSON.stringify({ revoked_at: new Date().toISOString() });

/** Ends one session. The caller removes its cookie even if the row could not be marked. */
export async function revokeToken(token: string | undefined) {
  if (!token || !TOKEN.test(token)) return;
  try {
    await sessionTable(`token_hash=eq.${hash(token)}&revoked_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: revoked() });
  } catch (error) { logFailure("sign-out", error); }
}

/** Ends every session of the account, the central one and every site's: "Salir" signs the person out everywhere at once. */
export async function revokeAccountSessions(accountId: string) {
  try {
    await sessionTable(`account_id=eq.${accountId}&revoked_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: revoked() });
  } catch (error) { logFailure("sign-out everywhere", error); }
}

// Attempts of the password routes, per key (an email, an address) and in total, in this server's memory: enough to slow down guessing.
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 10;
const LOCK_MS = 15 * 60_000;

export function tooMany(key: string, now = Date.now()) {
  const attempt = attempts.get(key);
  return Boolean(attempt && attempt.until > now && attempt.count >= MAX_ATTEMPTS);
}
export function countAttempt(key: string, now = Date.now()) {
  const attempt = attempts.get(key);
  const live = attempt && attempt.until > now;
  attempts.set(key, { count: live ? attempt.count + 1 : 1, until: live ? attempt.until : now + LOCK_MS });
}
export const forgetAttempts = (key: string) => attempts.delete(key);
