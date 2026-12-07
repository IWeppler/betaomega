/**
 * Provisional mark of a music site until it has a logo (options.logo): four equaliser bars in dark on a rounded square of the accent. The bars
 * are shared with the app icon (app/musica/[site]/icon), so both look the same.
 */
export const markBars = [0.42, 0.72, 0.56, 0.32] as const;

export function LogoMark({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <rect width="48" height="48" rx="12" className="fill-accent" />
    {markBars.map((height, n) => {
      const h = height * 32;
      return <rect key={n} x={11 + n * 7.5} y={(48 - h) / 2} width="4.5" height={h} rx="2.25" className="fill-accent-ink" />;
    })}
  </svg>;
}
