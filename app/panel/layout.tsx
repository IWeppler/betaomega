import { Toaster } from "@/shared/ui/toast";
import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "@/app/globals.css";
import "@/app/legacy.css";
import "./panel.css";
import { RegisterPanelServiceWorker } from "./register-panel-sw";

// Geist only for the panel: it reads as a work tool, apart from the sites' own brands.
const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-geist" });

export const metadata: Metadata = {
  title: { default: "BetaOmega", template: "%s | BetaOmega" },
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "BetaOmega", statusBarStyle: "default" },
  // BetaOmega's logo (scripts/generate-icons.mjs), also on the apps page (app/central/layout.tsx).
  icons: { icon: [{ url: "/betayomega-icon-32.png", sizes: "32x32", type: "image/png" }, { url: "/betayomega-icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/betayomega-icon-180.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2f2f1" };

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <div data-theme="panel" className={`panel ${geist.variable}`}>{children}<Toaster /><RegisterPanelServiceWorker /></div>;
}
