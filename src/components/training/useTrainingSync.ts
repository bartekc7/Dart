"use client";

import { useEffect } from "react";
import { api } from "@/lib/api";
import {
  readGoneTrainings, readStoredTraining, useStoredTraining, writeGoneTrainings, writeStoredTraining, type StoredTraining,
} from "@/lib/game/storage";
import { isTrainingOver, isTrainingState } from "@/lib/training";
import { isDirty, reconcile, sameState, type ServerTraining } from "@/lib/trainingSync";

/**
 * Synchronizacja trwającego treningu z serwerem, żeby dało się go dokończyć na innym
 * urządzeniu gracza. Telefon zostaje źródłem prawdy na czas braku sieci: każda rzutka
 * zapisuje się najpierw lokalnie, a na serwer idzie, gdy jest połączenie.
 */
let running: Promise<void> | null = null;
let again = false;

export function syncTraining(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      try {
        await syncOnce();
      } catch {
        // Brak sieci / brak ligi – spróbujemy przy następnej okazji, lokalna kopia działa dalej.
        return;
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Przerwany / odrzucony na tym urządzeniu trening ma zniknąć też z serwera (gdy nie ma sieci – później). */
export function forgetTraining(id: string) {
  const gone = readGoneTrainings();
  if (!gone.includes(id)) writeGoneTrainings([id, ...gone]);
  void syncTraining();
}

const local = (): StoredTraining | null => {
  const v = readStoredTraining();
  return v && isTrainingState(v.state) ? v : null;
};
const snapshot = () => JSON.stringify(readStoredTraining());

async function syncOnce() {
  // Najpierw kasujemy z serwera treningi przerwane tutaj – inaczej wróciłyby z serwera.
  for (const id of readGoneTrainings()) {
    await api(`/api/trainings/live?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    writeGoneTrainings(readGoneTrainings().filter((x) => x !== id));
  }
  for (let i = 0; i < 4; i++) {
    const before = snapshot();
    const mine = local();
    const { training: server } = await api<{ training: ServerTraining | null }>("/api/trainings/live");
    // Gracz rzucił w trakcie zapytania – liczymy od nowa na świeżym stanie.
    if (snapshot() !== before) continue;
    const step = reconcile(mine, server);
    if (step.kind === "none") return;
    if (step.kind === "set") {
      writeStoredTraining(step.value);
      return;
    }
    if (!mine) return;
    const res = await api<{ ok: true; rev: number } | { ok: false }>("/api/trainings/live", {
      method: "PUT",
      body: { id: mine.id, data: mine.state, base: mine.base ?? null },
    });
    if (!res.ok) continue; // ktoś był szybszy – kolejne okrążenie pokaże pytanie albo weźmie jego wersję
    const cur = readStoredTraining();
    if (!cur) return; // przerwany w międzyczasie – usunie go forgetTraining
    const base = { id: mine.id, rev: res.rev };
    const changed = cur.id !== mine.id || !sameState(cur.state, mine.state);
    writeStoredTraining({ ...cur, base, dirty: changed });
    if (!changed) return;
  }
}

/**
 * Włącza synchronizację na ekranie: od razu, po powrocie do aplikacji / sieci i po każdej
 * zmianie tutaj. `live` (ekran treningu) – dodatkowo co kilka sekund, żeby widzieć rzutki
 * z drugiego urządzenia otwartego w tym samym czasie.
 */
export function useTrainingSync(live: boolean) {
  const [stored] = useStoredTraining();
  const pending = !!stored && isTrainingState(stored.state) && !stored.conflict && !isTrainingOver(stored.state) && isDirty(stored);

  useEffect(() => {
    const kick = () => {
      if (document.visibilityState === "visible") void syncTraining();
    };
    kick();
    window.addEventListener("focus", kick);
    window.addEventListener("online", kick);
    window.addEventListener("pageshow", kick);
    document.addEventListener("visibilitychange", kick);
    const timer = live ? window.setInterval(kick, 4000) : undefined;
    return () => {
      window.removeEventListener("focus", kick);
      window.removeEventListener("online", kick);
      window.removeEventListener("pageshow", kick);
      document.removeEventListener("visibilitychange", kick);
      window.clearInterval(timer);
    };
  }, [live]);

  // Nowa rzutka – wysyłamy chwilę po niej (kilka szybkich rzutek = jeden zapis).
  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => void syncTraining(), 400);
    return () => window.clearTimeout(t);
  }, [pending, stored]);
}
