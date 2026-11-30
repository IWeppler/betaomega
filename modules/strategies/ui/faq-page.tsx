import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import { faq, severityScale } from "../domain/faq";
import { strategiesPath } from "../domain/strategy";
import { SeverityBadge } from "./severity-badge";

/**
 * The frequent questions (`faqPath`): each question opens in place (a native disclosure, keyboard and screen readers included) and has its own
 * anchor, so the strategies' filters can link straight to the one about severity. Both start open: there are few, and they are short.
 */
export function FaqPage() {
  return (
    <article className="mx-auto grid w-full max-w-3xl gap-10 px-4 pt-6 pb-16 sm:px-6">
      <Link href={strategiesPath} className="inline-flex items-center gap-1.5 justify-self-start font-semibold text-muted underline underline-offset-4 hover:text-ink">
        <ArrowLeft size={18} aria-hidden="true" />Todos los enemigos
      </Link>
      <header className="grid gap-3">
        <h1 className="m-0 font-display text-5xl/none font-bold text-balance text-ink sm:text-6xl/none">Preguntas frecuentes</h1>
        <p className="m-0 text-lg text-muted">Lo que conviene saber antes de leer a los enemigos.</p>
      </header>
      <div className="grid border-t border-line">
        {faq.map(entry => (
          <details key={entry.id} id={entry.id} open className="group scroll-mt-6 border-b border-line">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-display text-2xl font-bold text-ink hover:text-accent-text [&::-webkit-details-marker]:hidden">
              {entry.question}
              <ChevronDown size={24} aria-hidden="true" className="shrink-0 text-muted transition-transform duration-200 ease-standard group-open:rotate-180" />
            </summary>
            <div className="grid gap-4 pb-8">
              {entry.answer.map(paragraph => <p key={paragraph} className="m-0 text-lg/relaxed text-ink">{paragraph}</p>)}
              {entry.id === "dificultad" && (
                <dl className="m-0 grid gap-3">
                  {severityScale.map(({ severity, meaning }) => (
                    <div key={severity} className="grid gap-1 border border-line bg-surface p-4 sm:grid-cols-[9rem_1fr] sm:items-baseline sm:gap-4">
                      <dt><SeverityBadge severity={severity} /></dt>
                      <dd className="m-0 text-lg/relaxed text-ink">{meaning}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </details>
        ))}
      </div>
    </article>
  );
}
