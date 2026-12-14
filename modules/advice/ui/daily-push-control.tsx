"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { applicationServerKey } from "@/platform/notifications";
import { dailyPushPath } from "../domain/daily-push";

async function savePreference(subscription: PushSubscription, method: "PUT" | "DELETE") {
  const response = await fetch(dailyPushPath, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  if (!response.ok) throw new Error("Could not save push preference.");
}

export function DailyPushControl({ publicKey }: { publicKey: string }) {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [subscribed, setSubscribed] = useState(false);
  const [pending, setPending] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
    if (!(display.matches || standalone) || !("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return;
    let mounted = true;
    void navigator.serviceWorker.register("/yakuchil-sw.js", { updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then(async worker => {
        const current = await worker.pushManager.getSubscription();
        if (!mounted) return;
        setInstalled(true);
        setRegistration(worker);
        setSubscribed(Boolean(current));
        if (Notification.permission === "denied") setMessage("Permití las notificaciones de Yakuchil en los ajustes del dispositivo.");
      }).catch(() => {
        if (mounted) {
          setInstalled(true);
          setMessage("No se pudieron preparar los avisos. Volvé a abrir la app para reintentar.");
        }
      });
    return () => { mounted = false; };
  }, []);

  async function toggle() {
    if (!registration || pending) return;
    setPending(true);
    setMessage("");
    try {
      if (subscribed) {
        const current = await registration.pushManager.getSubscription();
        if (current) {
          await current.unsubscribe();
          await savePreference(current, "DELETE").catch(() => undefined);
        }
        setSubscribed(false);
        return;
      }
      // Call subscribe directly from the tap so iOS can show its permission prompt.
      const current = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey(publicKey),
      });
      try {
        await savePreference(current, "PUT");
        setSubscribed(true);
      } catch (error) {
        await current.unsubscribe().catch(() => undefined);
        throw error;
      }
    } catch {
      setMessage(Notification.permission === "denied"
        ? "Permití las notificaciones de Yakuchil en los ajustes del dispositivo."
        : "No se pudo cambiar el aviso diario. Probá de nuevo.");
    } finally {
      setPending(false);
    }
  }

  if (!installed) return null;
  const Icon = subscribed ? BellOff : Bell;
  return <div className="grid justify-items-start gap-1">
    <button type="button" onClick={() => void toggle()} disabled={!registration || pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-bold text-ink transition-[background-color,scale] duration-150 enabled:hover:bg-sunken enabled:active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100">
      <Icon size={17} aria-hidden="true" />
      {pending ? "Guardando…" : subscribed ? "Desactivar aviso diario" : "Activar aviso diario"}
    </button>
    {message && <p className="m-0 text-sm text-muted" role="status">{message}</p>}
  </div>;
}
