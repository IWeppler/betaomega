import "server-only";
import { profileVotes, type ProfileVote } from "@/modules/strategies";
import { publicStrategies, votesOfAccount } from "@/modules/strategies/server";
import type { Account } from "@/platform/accounts/server";
import { listSites } from "@/platform/sites/server";
import { siteAddress } from "./site-address";

// What a person did on each site, for their profile (docs/ROADMAP.md, C4): today the votes on the strategy sites. Each kind of site that keeps
// something of the account adds its own case here (Fropexio's bookings, Comidas del cielo's recipes) and its block in /perfil/[site].

type Base = { id: string; name: string; href: string };
/** `votes` is null when they could not be read: the profile still opens and that block says so. */
export type StrategySite = Base & { kind: "estrategias"; votes: ProfileVote[] | null };
export type AccountSite = StrategySite;

type Site = Awaited<ReturnType<typeof listSites>>[number];

/** The sites that can show something of an account, with what this account did on each. `only` limits it to one site (its detail page). */
export async function accountSites(account: Account, requestHost: string, only?: string): Promise<AccountSite[]> {
  const sites = (await listSites()).filter(site => (only === undefined || site.id === only) && keepsAccountData(site));
  return Promise.all(sites.map(site => strategySite(site, account, requestHost)));
}

const keepsAccountData = (site: Site) => site.kind === "estrategias" && Boolean(site.strategies);

async function strategySite(site: Site, account: Account, requestHost: string): Promise<StrategySite> {
  const { href } = siteAddress(site, requestHost);
  const base = { kind: "estrategias" as const, id: site.id, name: site.name, href };
  try {
    const [votes, data] = await Promise.all([votesOfAccount(site.id, account.id), publicStrategies(site.id, site.strategies!.solutionSite)]);
    return { ...base, votes: profileVotes(votes, data.strategies) };
  } catch (error) {
    console.error("[profile] votes read failed:", error instanceof Error ? error.message.slice(0, 200) : "error");
    return { ...base, votes: null };
  }
}
