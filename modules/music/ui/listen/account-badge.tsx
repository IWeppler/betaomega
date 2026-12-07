"use client";

import { useState } from "react";
import { useSiteAccount } from "@/platform/accounts/ui/site-account";
import { signInHref } from "./player";

/**
 * Top right of every page: «Ingresar» for a visitor; for a signed-in person, their Google photo, leading to their account. Without a photo
 * (an account made with a password) or when it fails to load, their initial stands in.
 */
export function AccountBadge() {
  const account = useSiteAccount();
  const [broken, setBroken] = useState(false);
  if (account.loading) return <span aria-hidden="true" className="size-11 animate-pulse rounded-full bg-surface motion-reduce:animate-none" />;
  if (!account.account) {
    return <a href={signInHref(account)} className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-bg no-underline transition-[opacity,scale] duration-150 hover:opacity-90 active:scale-95 motion-reduce:active:scale-100">
      Ingresar
    </a>;
  }
  const { name, picture } = account.account;
  return <a href={account.profile} aria-label={`Tu cuenta, ${name}`} title={name}
    className="grid size-11 place-items-center overflow-hidden rounded-full bg-accent text-lg font-bold text-accent-ink no-underline ring-2 ring-line-strong transition-[scale,box-shadow] duration-150 hover:scale-105 hover:ring-accent active:scale-95 motion-reduce:hover:scale-100">
    {picture && !broken
      // Google's own address, already checked on the server; next/image would need Google's hosts in its config for one 44 px picture.
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={picture} alt="" width={44} height={44} referrerPolicy="no-referrer" decoding="async" onError={() => setBroken(true)} className="size-full object-cover" />
      : name.slice(0, 1).toLocaleUpperCase("es")}
  </a>;
}
