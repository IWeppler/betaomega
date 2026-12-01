import { stepButton } from "./motion";

// The two buttons of the central host's pages, one pair for the bar, the profile and its pages. On hover the solid one steps toward the ink
// (accent-hover) and the outlined one gains a faint fill and a stronger edge; both step up 1px and sink when pressed (motion.ts).

const base = `inline-flex min-h-control items-center justify-center gap-2 rounded-control px-4 text-sm font-medium ${stepButton}`;

export const solidButton = `${base} bg-accent text-accent-ink hover:bg-accent-hover`;

export const outlinedButton = `${base} border border-line-strong bg-surface hover:border-ink/25 hover:bg-sunken`;
