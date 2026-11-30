"use client";

import { LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";
import { field, notice, primaryButton, quietButton } from "./buttons";

/**
 * An administrator's email and the panel's password, inside /ingresar, folded under the Google button like another way in. Only accounts with
 * role admin get in (`accounts.role`); the route checks the origin and limits the attempts (POST /api/cuenta/clave).
 */
export function AdminPassword({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/cuenta/clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo ingresar. Probá de nuevo.");
      window.location.assign(next);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo ingresar. Probá de nuevo.");
      setBusy(false);
    }
  };
  return (
    <details className="w-full text-left">
      <summary className={`${quietButton} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <LockKeyhole size={16} aria-hidden="true" />
        Ingresar con correo y contraseña
      </summary>
      <form onSubmit={submit} className="mt-3 grid gap-3">
        <label htmlFor="admin-email" className="sr-only">Correo</label>
        <input
          id="admin-email" name="email" type="email" required autoComplete="username" maxLength={254} placeholder="Correo"
          aria-invalid={error ? true : undefined} aria-describedby={error ? "admin-password-error" : undefined}
          className={field}
        />
        <label htmlFor="admin-password" className="sr-only">Contraseña del panel</label>
        <input
          id="admin-password" name="password" type="password" required autoComplete="current-password" maxLength={512} placeholder="Contraseña del panel"
          aria-invalid={error ? true : undefined} aria-describedby={error ? "admin-password-error" : undefined}
          className={field}
        />
        {error && <p id="admin-password-error" role="alert" className={notice}>{error}</p>}
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? "Ingresando…" : "Continuar"}
        </button>
      </form>
    </details>
  );
}
