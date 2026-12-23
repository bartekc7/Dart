import { api } from "./api";

/**
 * Powiadomienia o zaproszeniach na tym telefonie (strona przeglądarki).
 * Service worker rejestrujemy dopiero przy włączeniu – kto ich nie chce, nic nie pobiera.
 */
export type PushStatus = "unsupported" | "denied" | "off" | "on";

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function currentSub(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function pushStatus(): Promise<PushStatus> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await currentSub()) ? "on" : "off";
}

/** Wywołać wprost z dotknięcia: iPhone pyta o zgodę tylko wtedy. */
export async function enablePush(): Promise<PushStatus> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const { key } = await api<{ key: string }>("/api/push");
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  // Zapis z innym kluczem serwera zablokowałby nowy.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    await api("/api/push", { body: sub.toJSON() });
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
  return "on";
}

export async function disablePush(): Promise<PushStatus> {
  await api("/api/push", { method: "DELETE" });
  await (await currentSub())?.unsubscribe();
  return "off";
}

/** Przy starcie: telefon mógł zmienić adres powiadomień albo gracza – serwer dostaje aktualny zapis. */
export async function syncPush() {
  if ((await pushStatus()) !== "on") return;
  await api("/api/push", { body: (await currentSub())!.toJSON() });
}

/** W otwartej aplikacji zaproszenie widać w oknie, więc powiadomienia z ekranu blokady znikają. */
export async function clearNotifications() {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  for (const n of (await reg?.getNotifications()) ?? []) n.close();
}
