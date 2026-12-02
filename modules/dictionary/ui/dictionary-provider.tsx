"use client";

import { useRef, useState, type ReactNode } from "react";
import { PanelContext } from "@/platform/panel";

const reload = async () => {};
const setDirty = () => {};

/** The state the shell needs from a kind's provider. The screens load their own list (use-dictionary.ts), so there is nothing to load here. */
export function DictionaryProvider({ children }: { children: ReactNode }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const flushRef = useRef(async () => true);
  return <PanelContext.Provider value={{ ready: true, loadError: "", reload, error, setError, busy, setBusy, flushRef, setDirty }}>{children}</PanelContext.Provider>;
}
