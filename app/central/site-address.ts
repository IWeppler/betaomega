// The address of a site as the central host's pages link to it. Locally (the page open on a .localhost host) it is the site's .localhost host on
// the same port, so the apps can be seen while working; otherwise the site's canonical address.
export function siteAddress(site: { url: string; domains: string[] }, requestHost: string) {
  const [hostname, port] = requestHost.split(":");
  const local = hostname.endsWith(".localhost") ? site.domains.find(domain => domain.endsWith(".localhost")) : undefined;
  if (local) return { href: `http://${local}${port ? `:${port}` : ""}`, host: local };
  return { href: site.url.replace(/\/$/, ""), host: new URL(site.url).host };
}
