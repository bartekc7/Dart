import type { StoredTraining } from "./game/storage";
import { isTrainingOver, type TrainingState } from "./training";

/** Trening w toku zapisany na serwerze (z dowolnego urządzenia gracza). */
export interface ServerTraining {
  id: string;
  state: TrainingState;
  rev: number;
  updatedAt: number;
}

/** Ten sam stan treningu (bez względu na kolejność pól w JSON). */
export function sameState(a: TrainingState, b: TrainingState): boolean {
  return canonical(a) === canonical(b);
}
function canonical(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonical).join(",")}]`;
  if (x && typeof x === "object")
    return `{${Object.keys(x)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((x as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(x);
}

/** Zmiany tego urządzenia, których serwer nie ma. Zapis sprzed synchronizacji (bez `rev`) też trzeba wysłać. */
export function isDirty(local: StoredTraining): boolean {
  return local.dirty === true || local.base === undefined;
}

export type SyncStep =
  /** Nic do zrobienia. */
  | { kind: "none" }
  /** Zapisz w telefonie (null = usuń). */
  | { kind: "set"; value: StoredTraining | null }
  /** Wyślij zmiany tego urządzenia na serwer. */
  | { kind: "push" };

const adopt = (s: ServerTraining): StoredTraining => ({ id: s.id, state: s.state, base: { id: s.id, rev: s.rev }, dirty: false });

/** Czy serwer ma dokładnie tę wersję (null = brak treningu na serwerze). */
export const isBase = (base: StoredTraining["base"], server: ServerTraining | null) =>
  base == null ? server === null : !!server && server.id === base.id && server.rev === base.rev;

/**
 * Co zrobić, gdy wiemy, co jest na serwerze. Zasada: nigdy nie gubimy rzutek po cichu.
 * - urządzenie bez własnych zmian bierze wersję z serwera (także „zniknął” = zakończony/przerwany gdzie indziej),
 * - urządzenie ze zmianami wysyła je, jeśli serwer wciąż ma wersję, na której pracowało,
 * - w przeciwnym razie (oba urządzenia coś zmieniły) – pytanie do gracza.
 * Zakończony trening (ekran wyniku) zapisuje się sam do bazy, więc synchronizacja go nie rusza.
 */
export function reconcile(local: StoredTraining | null, server: ServerTraining | null): SyncStep {
  if (!local) return server ? { kind: "set", value: adopt(server) } : { kind: "none" };
  if (isTrainingOver(local.state)) return { kind: "none" };

  if (local.conflict) {
    // Drugie urządzenie mogło w międzyczasie dojść do tego samego – wtedy nie ma o co pytać.
    if (server && server.id === local.id && sameState(server.state, local.state)) return { kind: "set", value: adopt(server) };
    const prev = local.conflict.server;
    const same = isBase(prev && { id: prev.id, rev: prev.rev }, server);
    return same ? { kind: "none" } : { kind: "set", value: { ...local, conflict: { server } } };
  }

  if (!isDirty(local)) {
    if (!server) return { kind: "set", value: null };
    if (isBase(local.base, server) && server.id === local.id) return { kind: "none" };
    return { kind: "set", value: adopt(server) };
  }

  if (isBase(local.base, server)) return { kind: "push" };
  if (server && server.id === local.id && sameState(server.state, local.state)) return { kind: "set", value: adopt(server) };
  return { kind: "set", value: { ...local, conflict: { server } } };
}

/** Ile już rzucono – do pytania o konflikt („12 rzutek” albo „3 z 10 końcówek”). */
export function progressCount(s: TrainingState): { n: number; unit: "darts" | "rounds" } {
  return s.mode === "checkout" ? { n: s.results.length, unit: "rounds" } : { n: s.darts.length, unit: "darts" };
}
