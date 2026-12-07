"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/platform/panel";
import { hasPreview } from "@/platform/sites";
import { offerUndo } from "@/shared/ui/undo";
import { switchedMessage, type AppRow, type AppSwitch } from "../domain/apps";

/** Every route of this module answers `{ error }` with a message for the person, so that message is what gets thrown. */
async function request(init?: RequestInit): Promise<AppRow[]> {
  const response = await fetch("/api/panel/apps", {
    cache: "no-store",
    ...init,
  });
  const data = (await response.json().catch(() => null)) as {
    error?: string;
    apps?: AppRow[];
  } | null;
  if (!response.ok || !data?.apps)
    throw new Error(data?.error ?? "No se pudo completar. Probá de nuevo.");
  return data.apps;
}
const address = (url: string) => url.replace(/^https?:\/\//, "");
const send = (id: string, which: AppSwitch, on: boolean) =>
  request({
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, [which]: on }),
  });

function AppMark({ app }: { app: AppRow }) {
  if (app.panelIcon)
    return (
      <Image
        src={app.panelIcon}
        alt=""
        width={32}
        height={32}
        className="size-8 flex-none rounded-lg"
      />
    );
  return (
    <span
      aria-hidden="true"
      className="grid size-8 flex-none place-items-center rounded-lg bg-accent font-[650] text-accent-ink"
    >
      {app.name.slice(0, 1)}
    </span>
  );
}

const words: Record<AppSwitch, { label: string; on: string; off: string }> = {
  active: { label: "publicada", on: "Publicada", off: "Apagada" },
  listed: { label: "en la página de apps", on: "Aparece", off: "Oculta" },
};

/** One switch of an app. The word beside it says the state, so the colour is never the only sign. */
function Switch({
  app,
  which,
  busy,
  note,
  onChange,
}: {
  app: AppRow;
  which: AppSwitch;
  busy: boolean;
  note?: string;
  onChange: (on: boolean) => void;
}) {
  const on = app[which];
  return (
    <span className="grid justify-items-start">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`${app.name} ${words[which].label}`}
        aria-describedby={note ? `${app.id}-${which}-note` : undefined}
        disabled={busy}
        onClick={() => onChange(!on)}
        className="group inline-flex min-h-control items-center gap-2.5 rounded-control px-1 font-semibold text-ink disabled:opacity-55"
      >
        <span
          className={`relative h-6 w-11 flex-none rounded-full transition-colors duration-150 ${on ? "bg-accent" : "bg-line-strong"}`}
          aria-hidden="true"
        >
          <span
            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-sm transition-transform duration-150 motion-reduce:transition-none ${on ? "translate-x-5" : ""}`}
          />
        </span>
        <span className="min-w-20 text-left">
          {on ? words[which].on : words[which].off}
        </span>
      </button>
      {note && (
        <small
          id={`${app.id}-${which}-note`}
          className="px-1 text-xs text-muted"
        >
          {note}
        </small>
      )}
    </span>
  );
}

/**
 * Every app of the platform with two switches: «Publicada» (the public can reach its address) and «En la página de apps» (it appears on the
 * start page of the panel's host, while it is published). An app that is off still opens here in the panel. Each change can be undone.
 */
export function AppsScreen() {
  const router = useRouter();
  const [apps, setApps] = useState<AppRow[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setApps(await request());
      setError("");
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, []);
  // After the effect, not in it: the first read starts once the screen is on.
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const change = async (app: AppRow, which: AppSwitch, on: boolean) => {
    setBusy(app.id);
    setError("");
    try {
      setApps(await send(app.id, which, on));
      // The switcher of the sidebar reads the registry on the server: "sin publicar" under the name follows at once.
      router.refresh();
      offerUndo(switchedMessage(app.name, which, on), async () => {
        setApps(await send(app.id, which, !on));
        router.refresh();
      });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Aplicaciones"
        description="Qué apps funcionan y cuáles aparecen en la página de apps."
        actions={
          // The apps page is "/" of this same host (app/central); it never redirects an administrator to the panel.
          <a
            href="/"
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-control items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline hover:bg-sunken"
          >
            Ver la página de apps
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        }
      />
      {error && (
        <div className="mb-3 grid justify-items-start gap-2">
          <p
            role="alert"
            className="m-0 rounded-field border border-danger bg-surface px-3 py-2 text-danger"
          >
            {error}
          </p>
          {!apps && (
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-control items-center rounded-control border border-line-strong bg-surface px-3.5 font-semibold text-ink hover:bg-sunken"
            >
              Reintentar
            </button>
          )}
        </div>
      )}
      {!apps && !error && (
        <p className="text-muted" aria-busy="true">
          Cargando…
        </p>
      )}
      {apps && (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-semibold">
                  Aplicación
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Tipo
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-semibold max-sm:hidden"
                >
                  Dirección
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Publicada
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  En la página de apps
                </th>
              </tr>
            </thead>
            <tbody>
              {apps.map((app) => (
                <tr
                  key={app.id}
                  className="border-b border-line last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-4 py-2.5 font-semibold text-ink"
                  >
                    <span className="flex items-center gap-2.5">
                      <AppMark app={app} />
                      {app.name}
                    </span>
                  </th>
                  <td className="px-4 py-2.5 text-muted">{app.kindLabel}</td>
                  <td className="px-4 py-2.5 max-sm:hidden">
                    {/* An app that is off does not answer at its address; some kinds have a preview behind the session (/vista-previa, previewKinds). */}
                    {app.active || hasPreview(app.kind) ? (
                      <a
                        href={app.active ? app.url : `/vista-previa/${app.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-ink underline underline-offset-4"
                      >
                        {app.active ? address(app.url) : "Vista previa"}
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-muted">{address(app.url)}</span>
                    )}
                  </td>
                  <td className="px-4 py-1.5">
                    <Switch
                      app={app}
                      which="active"
                      busy={busy !== null}
                      onChange={(on) => void change(app, "active", on)}
                    />
                  </td>
                  <td className="px-4 py-1.5">
                    <Switch
                      app={app}
                      which="listed"
                      busy={busy !== null}
                      note={
                        app.listed && !app.active
                          ? "Aparece cuando esté publicada"
                          : undefined
                      }
                      onChange={(on) => void change(app, "listed", on)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
