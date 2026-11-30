// The controls of the sign-in page, shared by the page and the panel password form. Classes, not components: one is a link, one a button, one a
// summary. On a phone the page is dark (the picture fades into black) and the controls are pills; from md up the form sits on a light panel and
// they take the theme's radius. The primary one glows in the accent like the reference design.
export const primaryButton =
  "flex min-h-control w-full items-center justify-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-accent-ink shadow-[0_8px_20px_-8px_var(--color-accent)] transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60 md:rounded-control";

/** White on both: on a phone it stands out on the dark, on a computer it is the outlined button of the light panel. */
export const secondaryButton =
  "flex min-h-control w-full items-center justify-center gap-2.5 rounded-full border border-transparent bg-bg px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-sunken md:rounded-control md:border-line md:shadow-card";

/** The quieter way in: dark grey on a phone, like the reference, and the same outlined white as the secondary one on a computer. */
export const quietButton =
  "flex min-h-control w-full items-center justify-center gap-2.5 rounded-full border border-transparent bg-white/10 px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-white/15 md:rounded-control md:border-line md:bg-bg md:text-ink md:shadow-card md:hover:bg-sunken";

/** A text field that reads on the dark of a phone and on the light panel of a computer. */
export const field =
  "min-h-control w-full rounded-full border border-white/15 bg-white/10 px-4 text-sm text-white placeholder:text-white/50 md:rounded-field md:border-line md:bg-bg md:px-3.5 md:text-ink md:shadow-card md:placeholder:text-muted";

/** A notice (an error, "this account does not manage the sites"): the warning colours, legible on both backgrounds. */
export const notice = "w-full rounded-field border border-warn-line bg-warn-bg px-3 py-2 text-left text-sm text-warn-ink";
