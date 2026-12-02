import { BookA, Upload } from "lucide-react";
import type { PanelKind } from "@/platform/panel";
import { DictionaryProvider } from "./ui/dictionary-provider";

// Only a type comes from @/platform/panel here. A value would be part of the load cycle described in platform/README.md.
// The section name is unique across the whole panel (docs/ARCHITECTURE.md §4.1). The shell needs a PanelContext from the provider.
export const dictionaryPanel: PanelKind = {
  sections: [{ path: "palabras", label: "Palabras", icon: BookA }, { path: "importar", label: "Cargar varias", icon: Upload }],
  provider: (_site, children) => <DictionaryProvider>{children}</DictionaryProvider>,
};
