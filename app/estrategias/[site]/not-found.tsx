import Link from "next/link";

export default function NotFound() {
  return <div className="mx-auto grid max-w-3xl justify-items-start gap-4 px-4 py-16">
    <h1 className="m-0 font-display text-4xl font-bold text-ink">No encontramos esa estrategia</h1>
    <p className="m-0 text-muted">Puede que la dirección esté mal escrita o que ya no esté publicada.</p>
    <Link href="/" className="font-semibold text-ink underline underline-offset-4">Ver todas las estrategias</Link>
  </div>;
}
