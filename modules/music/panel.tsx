import { ChartLine, Disc3, Music, Tags } from "lucide-react";
import type { PanelKind } from "@/platform/panel";
import { MusicProvider } from "./ui/music-provider";

// Only a type comes from @/platform/panel here. A value would be part of the load cycle described in platform/README.md.
// The section names are unique across the whole panel (docs/ARCHITECTURE.md §4.1): "categorias" belongs to the recipe sites, so this one is
// "categorias-musica"; likewise "metricas" is theirs, so the metrics are "metricas-musica". The shell needs a PanelContext from the provider.
export const musicPanel: PanelKind = {
  sections: [
    { path: "canciones", label: "Canciones", icon: Music },
    { path: "albumes", label: "Álbumes", icon: Disc3 },
    { path: "categorias-musica", label: "Categorías", icon: Tags },
    { path: "metricas-musica", label: "Métricas", icon: ChartLine },
  ],
  provider: (_site, children) => <MusicProvider>{children}</MusicProvider>,
};
