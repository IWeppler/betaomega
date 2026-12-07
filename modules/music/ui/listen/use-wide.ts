"use client";

import { useSyncExternalStore } from "react";

// Whether the screen is a computer's (Tailwind's lg, 1024px): the player opens the lyrics over the page there and a full player on a phone.
const query = "(min-width: 1024px)";
const subscribe = (change: () => void) => {
  const list = window.matchMedia(query);
  list.addEventListener("change", change);
  return () => list.removeEventListener("change", change);
};

export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
