"use client";

import { useEffect, useState } from "react";

/**
 * Nie pozwala wygasić ekranu, dopóki komponent jest widoczny (np. w trakcie gry).
 * Przeglądarka zwalnia blokadę po schowaniu karty, więc po powrocie bierzemy ją
 * od nowa. Bez wsparcia (starsze przeglądarki) po prostu nic się nie dzieje.
 */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    async function acquire() {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) next.release().catch(() => {});
        else lock = next;
      } catch {
        // Np. tryb oszczędzania baterii – gra działa dalej, ekran może zgasnąć.
      }
    }

    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

/** Po ilu minutach bez zmian w grze podgląd pozwala już wygasić ekran. */
export const WATCH_IDLE_MS = 10 * 60 * 1000;

/**
 * Jak `useWakeLock`, ale tylko dopóki `key` (np. czas ostatniej zmiany gry)
 * zmienia się co najmniej raz na `idleMs`. Gdy ktoś zostawi podgląd na stole,
 * a gra stoi, ekran po tym czasie znowu może zgasnąć. Nowa zmiana wznawia blokadę.
 * Czas liczymy od chwili, gdy ten telefon zobaczył zmianę (bez zegara serwera).
 */
export function useWakeLockWhileChanging(key: string, active = true, idleMs = WATCH_IDLE_MS) {
  // Klucz, przy którym minął limit; nowa zmiana gry (inny klucz) od razu wznawia blokadę.
  const [idleKey, setIdleKey] = useState<string | null>(null);
  const idle = idleKey === key;
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setIdleKey(key), idleMs);
    return () => clearTimeout(timer);
  }, [key, active, idleMs]);
  useWakeLock(active && !idle);
}
