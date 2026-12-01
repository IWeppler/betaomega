import Link from "next/link";

export default function NotFound() {
  return <div className="mx-auto grid w-full max-w-3xl justify-items-start gap-4 px-4 py-16">
    <h1 className="m-0 font-display text-4xl font-semibold text-ink">Página no encontrada</h1>
    <p className="m-0 text-muted">La dirección no existe o todavía no está publicada.</p>
    <Link href="/" className="font-semibold text-ink underline underline-offset-4">Volver al inicio</Link>
  </div>;
}
