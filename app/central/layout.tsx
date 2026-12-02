import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "@/app/globals.css";

// The public pages of the panel's host: the apps ("/"), the sign-in for everybody ("/ingresar") and the profile ("/perfil" and its pages per app,
// docs/ROADMAP.md, C1 and C4). proxy.ts rewrites those paths here; no other host can reach this tree. The panel's look without the panel: no manifest nor service worker, so a visitor
// is never offered to install the admin app. The installed panel still opens here: its start_url is /ingresar, inside its scope.
const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-geist" });

export const metadata: Metadata = {
  title: { default: "BetaOmega", template: "%s | BetaOmega" },
  // The same logo as the panel's tab and installed app (scripts/generate-icons.mjs).
  icons: { icon: [{ url: "/betayomega-icon-32.png", sizes: "32x32", type: "image/png" }, { url: "/betayomega-icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/betayomega-icon-180.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <div data-theme="central" className={`${geist.variable} min-h-dvh bg-bg font-text text-ink`}>{children}</div>;
}
