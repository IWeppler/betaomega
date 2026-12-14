self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let notice;
  try { notice = event.data?.json(); } catch { /* A malformed message still gets a visible notification. */ }
  event.waitUntil(self.registration.showNotification(notice?.title || "Zanshei del día", {
    body: notice?.body || "Abrí Yakuchil para leer el consejo de hoy.",
    tag: notice?.tag || "zanshei",
    icon: "/icons/yakuchil-icon-192.png",
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL("/?zanshei=1", self.location.origin).href;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find(client => new URL(client.url).origin === self.location.origin);
    const navigated = await open?.navigate(url).catch(() => null);
    if (navigated) await navigated.focus();
    else await self.clients.openWindow(url);
  })());
});
