import { Blobatar } from "@blobatar/react";
import type { Account } from "@/platform/accounts/server";

/**
 * The person's picture on the central host's pages: a blobatar, a small figure drawn from their email, the same one every time and on every
 * page. The still version (an <img> with the drawing inside its address), so it needs no stylesheet and no script. Decorative: the link or the
 * name beside it says who it is.
 */
export function Avatar({ account, size }: { account: Pick<Account, "email">; size: number }) {
  return <Blobatar name={account.email} size={size} background="circle" alt="" className="block shrink-0" />;
}
