import "server-only";
import { sameOrigin } from "@/lib/auth";
import { panelTable } from "@/platform/db";
import {
  accountOfToken, accountTable, cookieOf, createAccountSession, hash, json, logFailure, missing, newToken, onCentralHost, originOf, panelHosts,
  redirect, siteHosts, siteOfHost, type Account,
} from "./core";
import {
  ACCOUNT_COOKIE, centralOriginFor, googlePicture, HANDOFF_SECONDS, PROFILE_PATH, REDEEM_PATH, returnTarget, safeLocalPath, SESSION_SECONDS, SIGN_IN_PATH,
  SITE_COOKIE, TOKEN,
} from "./index";

// The account on the sites (docs/ROADMAP.md, C2). Cookies never cross hosts: the panel's host issues a one-time code for one site and host,
// the site turns it into its own session, and the site's pages ask /api/cuenta/yo in the browser, so their cached HTML never holds a person.

type HandoffRow = { account_id: string; site_id: string; host: string };
const handoffTable = panelTable<HandoffRow>("account_handoffs", missing);

const siteCookie = (value: string, maxAge: number, secure: boolean) =>
  `${SITE_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

/**
 * GET /api/cuenta/traspaso?volver=<a site's address> on the panel's host: with the central session, issues the code for that site and sends the
 * browser to the site's redeem route. Without a session, to /ingresar, which comes back here after signing in.
 */
export async function issueHandoff(request: Request) {
  const { origin, host } = originOf(request);
  if (!onCentralHost(host)) return new Response("No encontrado", { status: 404 });
  const target = returnTarget(new URL(request.url).searchParams.get("volver"), await siteHosts());
  if (target.startsWith("/")) return redirect(`${origin}${target}`);
  const destination = new URL(target);
  try {
    const [account, site] = await Promise.all([accountOfToken(cookieOf(request, ACCOUNT_COOKIE)), siteOfHost(destination.hostname)]);
    if (!account) return redirect(`${origin}${SIGN_IN_PATH}?${new URLSearchParams({ volver: target })}`);
    if (!site) return redirect(`${origin}${PROFILE_PATH}`);
    const code = newToken();
    await handoffTable("", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        code_hash: hash(code), account_id: account.id, site_id: site.id, host: destination.hostname.toLowerCase(),
        expires_at: new Date(Date.now() + HANDOFF_SECONDS * 1000).toISOString(),
      }),
    });
    const back = `${destination.pathname}${destination.search}${destination.hash}`;
    return redirect(`${destination.origin}${REDEEM_PATH}?${new URLSearchParams({ code, volver: back })}`);
  } catch (error) {
    logFailure("handoff", error);
    return redirect(target);
  }
}

/**
 * GET /api/cuenta/canje?code=…&volver=/… on a site's host: uses the code once (it must be fresh, unused and issued for this very host), opens the
 * site's own session and goes back to the page. A bad code just goes back, signed out.
 */
export async function redeemHandoff(request: Request) {
  const { origin, host, secure } = originOf(request);
  const params = new URL(request.url).searchParams;
  const back = `${origin}${safeLocalPath(params.get("volver"))}`;
  const code = params.get("code") ?? "";
  if (onCentralHost(host) || !TOKEN.test(code)) return redirect(back);
  try {
    const now = new Date().toISOString();
    // Marking it used and reading it is one statement: two tabs with the same code cannot both get a session.
    const [handoff] = await handoffTable(`code_hash=eq.${hash(code)}&used_at=is.null&expires_at=gt.${encodeURIComponent(now)}`, {
      method: "PATCH", body: JSON.stringify({ used_at: now }),
    });
    const site = await siteOfHost(host);
    if (!handoff || !site || handoff.site_id !== site.id || handoff.host !== host.toLowerCase().replace(/:\d+$/, "")) return redirect(back);
    const token = await createAccountSession(handoff.account_id, site.id);
    return redirect(back, [siteCookie(token, SESSION_SECONDS, secure)]);
  } catch (error) {
    logFailure("redeem", error);
    return redirect(back);
  }
}

/**
 * The account signed in on this site's host, for the site's own routes (votes, the age gate, the music). Null when nobody is, or on any failure.
 * A site's page opened on the central host (the panel's preview, localhost while developing) has no site session there: the central one counts.
 */
export async function siteAccountOf(request: Request, siteId: string): Promise<Account | null> {
  try {
    return onCentralHost(originOf(request).host)
      ? await accountOfToken(cookieOf(request, ACCOUNT_COOKIE))
      : await accountOfToken(cookieOf(request, SITE_COOKIE), siteId);
  } catch { return null; }
}

/** The account's Google photo, or null. Read apart from the session, so a base without the column yet still signs people in. */
async function pictureOf(accountId: string) {
  try {
    const [row] = await accountTable(`select=picture&id=eq.${accountId}&limit=1`) as unknown as { picture?: string | null }[];
    return googlePicture(row?.picture);
  } catch { return null; }
}

/**
 * GET /api/cuenta/yo on a site's host: who is signed in here, for the person icon and the age gate, and where to sign in and see the profile.
 * Only the first name and the photo: the page does not need the email. On the central host (a site's page seen from there) it is the central
 * session's person.
 */
export async function siteMe(request: Request) {
  const { host } = originOf(request);
  const central = centralOriginFor(host, panelHosts());
  const links = { signIn: `${central}${SIGN_IN_PATH}`, profile: `${central}${PROFILE_PATH}` };
  const site = onCentralHost(host) ? null : await siteOfHost(host).catch(() => null);
  const account = onCentralHost(host) || site ? await siteAccountOf(request, site?.id ?? "") : null;
  const picture = account ? await pictureOf(account.id) : null;
  return json({ ...links, account: account ? { name: account.name.split(" ")[0] || account.email.split("@")[0], adult: account.adult, picture } : null }, 200);
}

/** POST /api/cuenta/mayor on a site's host: the signed-in person confirmed being over 21; it is kept on the account, once. */
export async function confirmAdult(request: Request) {
  const { host } = originOf(request);
  if (onCentralHost(host) || !sameOrigin(request)) return json({ error: "Origen no permitido." }, 403);
  const site = await siteOfHost(host).catch(() => null);
  const account = site ? await siteAccountOf(request, site.id) : null;
  if (!account) return json({ error: "Ingresá para guardar tu confirmación." }, 401);
  try {
    await accountTable(`id=eq.${account.id}&adult_at=is.null`, {
      method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ adult_at: new Date().toISOString() }),
    });
    return json({ ok: true }, 200);
  } catch (error) {
    logFailure("adult confirmation", error);
    return json({ error: "No se pudo guardar. Probá de nuevo." }, 500);
  }
}
