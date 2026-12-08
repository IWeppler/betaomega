import type { ButtonHTMLAttributes, ReactNode } from "react";

// The visual pieces of the panel screens, with tokens only. Same shapes as the other modules' (modules may not share code), kept to what is used here.

const base = "inline-flex min-h-control items-center justify-center gap-2 rounded-control px-3.5 font-semibold transition-[background-color,border-color,color,scale] duration-150 ease-out not-disabled:active:scale-[0.97] motion-reduce:not-disabled:active:scale-100 disabled:opacity-55";
const variants = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover",
  quiet: "border border-line-strong bg-surface text-ink hover:bg-sunken",
};

export function Button({ variant = "quiet", type = "button", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type={type} className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export const fieldClass = "w-full rounded-field border border-line-strong bg-surface px-3 py-2 text-ink disabled:opacity-55";

/** A labelled field with an optional hint under the label. */
export function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor: string; children: ReactNode }) {
  return <div className="grid gap-1.5">
    <label htmlFor={htmlFor} className="font-semibold text-ink">{label}</label>
    {hint && <p className="m-0 text-sm text-muted">{hint}</p>}
    {children}
  </div>;
}

export function Notice({ children, tone = "danger" }: { children: ReactNode; tone?: "danger" | "warn" }) {
  return tone === "danger"
    ? <p role="alert" className="m-0 rounded-field border border-danger bg-surface px-3 py-2 text-danger">{children}</p>
    : <p className="m-0 rounded-field border border-warn-line bg-warn-bg px-3 py-2 text-warn-ink">{children}</p>;
}

export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section aria-label={label} className={`rounded-card border border-line bg-surface p-4 ${className}`}>{children}</section>;
}

/** One of a row of mutually exclusive choices (the metrics' period). */
export function Choice({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={pressed} onClick={onClick}
    className="inline-flex min-h-control items-center rounded-control border border-line px-3.5 font-semibold text-muted transition-colors hover:bg-sunken aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{children}</button>;
}
