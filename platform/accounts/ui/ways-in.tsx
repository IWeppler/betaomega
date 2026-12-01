"use client";

import { ArrowLeft, Mail } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { field, notice, primaryButton, quietButton, secondaryButton } from "./buttons";

type Mode = "start" | "login" | "register";

const titles: Record<Exclude<Mode, "start">, string> = { login: "Ingresá con tu correo", register: "Creá tu cuenta" };

/**
 * The ways in on /ingresar. At first, Google and «Continuar con correo»; choosing the email turns this same block into its form (no unfolding
 * below), to sign in or to register, with a way back. After either, the browser goes to `after` (/ingresar again), which sends each person where
 * their role says: the panel, the site they came from or their profile. With `signUp` it opens on the form to create an account.
 */
export function WaysIn({ googleHref, after, signUp = false }: { googleHref: string; after: string; signUp?: boolean }) {
  const [mode, setMode] = useState<Mode>(signUp ? "register" : "start");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const go = (next: Mode) => {
    setMode(next);
    setError("");
    // The block changed under the person: the focus moves to its title, so a screen reader says where they are.
    requestAnimationFrame(() => heading.current?.focus());
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(mode === "register" ? "/api/cuenta/registro" : "/api/cuenta/clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name") ?? undefined, email: form.get("email"), password: form.get("password") }),
      });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo continuar. Probá de nuevo.");
      window.location.assign(after);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo continuar. Probá de nuevo.");
      setBusy(false);
    }
  };

  if (mode === "start") {
    return (
      <div className="flex w-full flex-col gap-3">
        <a href={googleHref} className={secondaryButton}>
          <GoogleMark />
          Continuar con Google
        </a>
        <div className="flex items-center gap-3 py-1 text-xs tracking-widest text-white/50 uppercase md:text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-white/15 md:bg-line" />o
          <span className="h-px flex-1 bg-white/15 md:bg-line" />
        </div>
        <button type="button" className={quietButton} onClick={() => go("login")}>
          <Mail size={16} aria-hidden="true" />
          Continuar con correo
        </button>
      </div>
    );
  }

  const registering = mode === "register";
  const describedBy = error ? "ways-in-error" : undefined;
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3 text-left" aria-labelledby="ways-in-title">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => go("start")} aria-label="Volver a las otras formas de ingresar"
          className="grid size-control shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white md:text-muted md:hover:bg-sunken md:hover:text-ink">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <h2 id="ways-in-title" ref={heading} tabIndex={-1} className="font-medium outline-none">{titles[mode]}</h2>
      </div>
      {registering && (
        <>
          <label htmlFor="ways-in-name" className="sr-only">Nombre</label>
          <input id="ways-in-name" name="name" required autoComplete="name" maxLength={80} placeholder="Nombre" aria-describedby={describedBy} className={field} />
        </>
      )}
      <label htmlFor="ways-in-email" className="sr-only">Correo</label>
      <input id="ways-in-email" name="email" type="email" required autoComplete="email" maxLength={254} placeholder="Correo" aria-describedby={describedBy} className={field} />
      <label htmlFor="ways-in-password" className="sr-only">Contraseña</label>
      <input
        id="ways-in-password" name="password" type="password" required maxLength={200} minLength={registering ? 8 : undefined}
        autoComplete={registering ? "new-password" : "current-password"} placeholder={registering ? "Contraseña (8 caracteres o más)" : "Contraseña"}
        aria-describedby={describedBy} className={field}
      />
      {error && <p id="ways-in-error" role="alert" className={notice}>{error}</p>}
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? (registering ? "Creando la cuenta…" : "Ingresando…") : registering ? "Crear cuenta" : "Ingresar"}
      </button>
      <p className="text-center text-sm text-white/70 md:text-muted">
        {registering ? "¿Ya tenés cuenta? " : "¿No tenés cuenta? "}
        <button type="button" onClick={() => go(registering ? "login" : "register")}
          className="font-medium text-white underline underline-offset-4 md:text-accent-text">
          {registering ? "Ingresá" : "Registrate"}
        </button>
      </p>
    </form>
  );
}

/** Google's "G", in its own colours as its branding asks. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
