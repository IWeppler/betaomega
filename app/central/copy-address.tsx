"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * A small button beside an app's address, under its card: copies the address and turns into a check for two seconds. A screen reader hears
 * «Dirección copiada» through the status line. If the browser refuses the clipboard (no permission, an insecure page), nothing changes.
 */
export function CopyAddress({ address, name }: { address: string; name: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      // The clipboard is not available here; the address stays visible beside the button to copy by hand.
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? `Dirección de ${name} copiada` : `Copiar la dirección de ${name}`}
        title={copied ? "Copiado" : "Copiar dirección"}
        className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-sunken hover:text-ink active:scale-[.94] ${copied ? "text-success" : "text-muted"}`}
      >
        {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      </button>
      <span role="status" className="sr-only">{copied ? "Dirección copiada" : ""}</span>
    </>
  );
}
