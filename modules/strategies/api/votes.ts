import { siteAccountOf } from "@/platform/accounts/server";
import { sameOrigin } from "@/platform/auth/server";
import { getSite } from "@/platform/sites/server";
import { cleanVote, maxVotesPerHour } from "../domain/votes";
import { voteTally } from "../domain/profile";
import { isPublishedStrategy, publishedStrategyIds } from "../data/strategies";
import { accountVoterOf, castVote, hashAddress, isVoterId, markVoteAccount, newVoterId, recentVotes, voteCounts, voterOf, votesOfAccount } from "../data/votes";

// The readers' votes on a strategy's page (docs/PATTERNS.md, pattern 8): «Me identifiqué» or «Identifiqué». Public: no session, but the same
// origin to write, one vote per browser (a random cookie) and strategy, and a limit per address.

type SiteContext = { params: Promise<{ site: string }> };
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: noStore });
const cookieName = "strategy_voter";
const twoYears = 2 * 365 * 24 * 3600;

async function publicSite(context: SiteContext) {
  const site = await getSite((await context.params).site);
  return site?.kind === "estrategias" && site.strategies ? site : undefined;
}

function voterCookie(request: Request) {
  const value = request.headers.get("cookie")?.split(/;\s*/).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  return isVoterId(value) ? value : undefined;
}

/** Validation goes to the person as it is; Supabase failures (they carry a code) are logged and summed up. */
function failure(error: unknown, action: string) {
  if (error instanceof SyntaxError) return fail(400, "Datos inválidos.");
  if (error instanceof Error && !("code" in error)) return fail(400, error.message);
  console.error(`[strategies] ${action} failed:`, error);
  return fail(500, `No se pudo ${action}. Probá de nuevo en unos minutos.`);
}

/** GET ?strategy=<id>: the strategy's counts and this browser's vote. Never cached: the page around it is. */
export async function getVotes(request: Request, context: SiteContext) {
  const site = await publicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  const strategyId = new URL(request.url).searchParams.get("strategy") ?? "";
  if (!/^[\w-]{1,100}$/.test(strategyId)) return fail(400, "Estrategia inválida.");
  try {
    const account = await siteAccountOf(request, site.id);
    const voterId = voterCookie(request);
    const voter = account ? accountVoterOf(account.id) : voterId ? voterOf(voterId) : null;
    return Response.json(await voteCounts(site.id, strategyId, voter), { headers: noStore });
  } catch (error) {
    console.error("[strategies] votes read failed:", error);
    return fail(500, "No se pudieron leer los votos. Probá de nuevo en unos minutos.");
  }
}

/** POST { strategyId, kind }: casts, changes or (kind null) takes back this browser's vote, and answers the new counts. */
export async function postVote(request: Request, context: SiteContext) {
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");
  const site = await publicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const text = await request.text();
    if (text.length > 500) return fail(413, "Voto inválido.");
    const vote = cleanVote(JSON.parse(text));
    if (!await isPublishedStrategy(site.id, vote.strategyId)) return fail(404, "Esa estrategia ya no está publicada.");
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const ipHash = hashAddress(forwarded || request.headers.get("x-real-ip") || "local");
    if (await recentVotes(site.id, ipHash, maxVotesPerHour) >= maxVotesPerHour) return fail(429, "Votaste muchas veces seguidas. Probá de nuevo en un rato.");
    // Signed in, the vote is the account's (and its profile lists it); otherwise, this browser's, by its random cookie.
    const account = await siteAccountOf(request, site.id);
    if (account) {
      const voter = accountVoterOf(account.id);
      const counts = await castVote(site.id, vote.strategyId, voter, vote.kind, ipHash);
      // The vote counts even if the account cannot be noted (schema.sql not run yet): only the profile would miss it.
      if (vote.kind) await markVoteAccount(site.id, vote.strategyId, voter, account.id).catch(error => console.error("[strategies] vote account failed:", error));
      return Response.json(counts, { headers: noStore });
    }
    const known = voterCookie(request);
    const voterId = known ?? newVoterId();
    const counts = await castVote(site.id, vote.strategyId, voterOf(voterId), vote.kind, ipHash);
    const headers = new Headers(noStore);
    if (!known) {
      const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
      headers.append("Set-Cookie", `${cookieName}=${voterId}; Path=/; Max-Age=${twoYears}; HttpOnly; SameSite=Lax${secure}`);
    }
    return Response.json(counts, { headers });
  } catch (error) { return failure(error, "guardar tu voto"); }
}

/**
 * GET: how many strategies the signed-in person recognized, `{ self, other, total }`, counted as their profile counts them (only strategies
 * still published). 401 without an account: a guest's votes live in a browser cookie and are not summed.
 */
export async function getMyVotes(request: Request, context: SiteContext) {
  const site = await publicSite(context);
  if (!site) return fail(404, "Sitio no encontrado.");
  try {
    const account = await siteAccountOf(request, site.id);
    if (!account) return fail(401, "Ingresá para ver tus votos.");
    const [votes, published] = await Promise.all([votesOfAccount(site.id, account.id), publishedStrategyIds(site.id)]);
    return Response.json(voteTally(votes.filter(vote => published.has(vote.strategyId))), { headers: noStore });
  } catch (error) {
    console.error("[strategies] own votes read failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return fail(500, "No se pudieron leer tus votos.");
  }
}
