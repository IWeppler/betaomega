import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faqPath } from "@/modules/strategies";
import { FaqPage } from "@/modules/strategies/ui/public";
import { strategySite } from "../public-data";

// The frequent questions of a strategy site. Static content: rendered once per site and kept.
export function generateStaticParams() { return []; }
// Same as publicRevalidate (platform/sites/public-cache.ts); segment config must be a literal.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Preguntas frecuentes",
  description: "Qué son los enemigos estratégicos y qué quieren decir leve, grave y extremo.",
  alternates: { canonical: faqPath },
};

export default async function FaqRoute({ params }: { params: Promise<{ site: string }> }) {
  if (!await strategySite(params)) notFound();
  return <FaqPage />;
}
