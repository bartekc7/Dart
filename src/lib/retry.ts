import { ApiError } from "./api";

/**
 * Odstępy (ms) między cichymi ponowieniami wczytania danych. Telefon po
 * wybudzeniu aplikacji z tła często przez chwilę nie ma jeszcze sieci,
 * a świeżo uruchomiony serwer potrafi raz odpowiedzieć błędem.
 */
export const RETRY_DELAYS = [500, 1000, 2000, 3000, 4000];

/** Czy warto spróbować jeszcze raz: brak sieci, przekroczony czas albo błąd serwera (5xx poza „brak bazy”). */
export function isRetryable(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  if (e.code === "no_database") return false;
  return e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500;
}

/**
 * Wywołuje `fn`, a przy błędzie przejściowym ponawia po kolejnych odstępach z `delays`.
 * Gdy wszystkie próby zawiodą (albo błąd nie jest przejściowy) – rzuca ostatni błąd.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  {
    delays = RETRY_DELAYS,
    shouldRetry = isRetryable,
    sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  }: { delays?: number[]; shouldRetry?: (e: unknown) => boolean; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const wait = delays[attempt];
      if (wait === undefined || !shouldRetry(e)) throw e;
      await sleep(wait);
    }
  }
}
