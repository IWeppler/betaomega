"use client";

import { useSiteAccount } from "@/platform/accounts/ui/site-account";

/**
 * «TU PERFIL», beside the frequent questions, only for someone signed in on this site: their profile (on the panel's host) lists what they
 * identified and the solutions. Signed out, or while asking, nothing shows, so the line does not jump for a guest.
 */
export function ProfileLink({ className }: { className: string }) {
  const session = useSiteAccount();
  if (session.loading || !session.account) return null;
  return <a href={session.profile} className={className}>Tu perfil</a>;
}
