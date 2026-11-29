import { Lightbulb } from "lucide-react";
import type { PanelKind } from "@/platform/panel";
import { StrategiesProvider } from "./ui/strategies-provider";

// Only a type comes from @/platform/panel here. A value would be part of the load cycle described in platform/README.md.
// The section name is unique across the whole panel (docs/ARCHITECTURE.md §4.1). The shell needs a PanelContext from the provider.
export const strategiesPanel: PanelKind = {
  sections: [{ path: "estrategias", label: "Estrategias", icon: Lightbulb }],
  provider: (_site, children) => <StrategiesProvider>{children}</StrategiesProvider>,
};
