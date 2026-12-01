/** Najdłuższa przerwa po kolejnych błędach (brak sieci, awaria serwera). */
export const MAX_BACKOFF_MS = 30_000;

/**
 * Przerwa do następnego pytania: normalnie `everyMs`, a po kolejnych błędach
 * dwa razy dłużej za każdym razem (1,5 → 3 → 6 → 12 → 24 → 30 s), żeby telefon
 * bez sieci albo przy awarii serwera nie pytał w kółko. Pierwsza udana odpowiedź
 * wraca do zwykłego tempa; powrót do aplikacji i odzyskanie sieci pytają od razu.
 */
export function pollDelay(everyMs: number, failures: number): number {
  if (failures <= 0) return everyMs;
  return Math.min(Math.max(everyMs, MAX_BACKOFF_MS), everyMs * 2 ** failures);
}
