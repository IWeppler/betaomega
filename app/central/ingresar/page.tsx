import { SignIn } from "@/platform/accounts/ui/sign-in";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ingresar", robots: { index: false, follow: false } };
// The page is black from edge to edge, and so is the phone's browser bar (the theme's ink).
export const viewport = { themeColor: "#141413" };
export default SignIn;
