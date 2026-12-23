/*
 * Service worker: tylko powiadomienia o zaproszeniach (push), bez pamięci podręcznej.
 * Treść przygotowuje serwer: src/lib/server/push.ts.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let msg = {};
  try {
    msg = e.data.json();
  } catch {}
  // Powiadomienie pokazujemy zawsze: iPhone odbiera zgodę aplikacji, która po push nic nie pokaże.
  e.waitUntil(
    self.registration.showNotification(msg.title || "Dart", {
      body: msg.body || "",
      tag: msg.tag || "dart",
      renotify: true,
      icon: "/icon-192.png",
      vibrate: [120, 60, 120],
      data: { url: msg.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(open(e.notification.data?.url || "/"));
});

async function open(url) {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  // Panel admina to osobna aplikacja pod tym samym adresem.
  const app = all.find((c) => !/^\/a(dmin)?(\/|$)/.test(new URL(c.url).pathname));
  // Otwarta aplikacja sama pokaże okno zaproszenia, więc jej nie przeładowujemy
  // (ktoś może być w trakcie wpisywania serii albo treningu).
  if (app) {
    try {
      return await app.focus();
    } catch {}
  }
  return self.clients.openWindow(url);
}
