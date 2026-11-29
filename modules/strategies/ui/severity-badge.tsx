import { severityInfo, type Severity } from "../domain/strategy";

// Only the marks are tinted: yellow, orange or red. The word stays in the text colour and says the same, so colour is never the only sign.
const tints: Record<Severity, string> = {
  leve: "bg-severity-leve",
  grave: "bg-severity-grave",
  extremo: "bg-severity-extremo",
};

/** "Extremo ▮▮▮": the difficulty of a strategy, on its card, its page and the panel's list. The marks left over stay grey. */
export function SeverityBadge({ severity, className = "" }: { severity: Severity; className?: string }) {
  const { label, marks } = severityInfo[severity];
  return <span className={`inline-flex min-h-7 items-center gap-2 text-sm font-bold text-ink ${className}`}>
    {label}
    <span className="flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3].map(n => <span key={n} className={`h-3 w-1.5 rounded-full ${n <= marks ? tints[severity] : "bg-line-strong"}`} />)}
    </span>
  </span>;
}
