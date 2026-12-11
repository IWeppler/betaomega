import Link from "next/link";

export default function NotFound() {
  return (
    <main data-theme="conversor" className="grid min-h-dvh content-center justify-items-center gap-4 bg-bg px-4 text-center text-ink">
      <h1 className="m-0 text-3xl font-semibold">Página no encontrada</h1>
      <Link href="/" className="inline-grid min-h-11 place-items-center rounded-field bg-accent px-4 text-accent-ink">Volver al conversor</Link>
    </main>
  );
}
