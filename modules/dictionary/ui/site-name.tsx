"use client";

import { useEffect, useState } from "react";
import DecryptedText from "@/shared/ui/decrypted-text";

/** How long each name stays decoded before the next one scrambles in, in ms. */
const HOLD_MS = 10000;

/**
 * The site's name in the bar, decoding letter by letter and taking turns with its meaning ("El lenguaje del Cielo").
 * Each new text starts scrambled and decodes (DecryptedText with animateOn "view" restarts when its text changes).
 */
export function SiteName({ names }: { names: string[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (names.length < 2) return;
    const timer = setInterval(() => setIndex(current => (current + 1) % names.length), HOLD_MS);
    return () => clearInterval(timer);
  }, [names.length]);

  return (
    <DecryptedText
      text={names[index] ?? names[0] ?? ""}
      animateOn="view"
      sequential
      revealDirection="start"
      speed={55}
      scrambleColor="var(--color-accent)"
      characters="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    />
  );
}
