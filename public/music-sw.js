/* The public music home can reopen offline. Audio is stored separately by the player. */
const SHELL = "music-shell-v1";
const home = new URL("/", self.location.origin).href;

async function saveHome() {
  const cache = await caches.open(SHELL);
  const response = await fetch(home, { cache: "reload" });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("Music home is unavailable");
  }
  const html = await response.text();
  const assets = [...new Set(Array.from(
    html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), match => match[1],
  ))];
  if (!assets.length) throw new Error("Music home has no application assets");
  await cache.addAll(assets);
  const offline = html.replace("<head>", '<head><meta name="music-offline-shell" content="1">');
  await cache.put(home, new Response(offline, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
}

self.addEventListener("install", event => event.waitUntil(saveHome().then(() => self.skipWaiting())));

self.addEventListener("message", event => {
  if (event.data !== "save-music-home" || !event.ports[0]) return;
  event.waitUntil(saveHome().then(() => event.ports[0].postMessage(true), () => event.ports[0].postMessage(false)));
});

self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (request.destination === "image" && request.mode === "no-cors") {
    event.respondWith((async () => {
      const cache = await caches.open("music-covers");
      return await cache.match(request) ?? fetch(request);
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        if (url.pathname !== "/") return Response.redirect(home);
        const cache = await caches.open(SHELL);
        return await cache.match(home) ?? Response.error();
      }
    })());
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => undefined);
      return response;
    })());
  }
});
