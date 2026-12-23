/**
 * Lokalna kopia ostatnio wczytanego stanu ligi. Gdy po wejściu w aplikację
 * serwer albo sieć chwilowo zawiodą, pokazujemy ostatnie znane dane zamiast
 * ekranu błędu. Od niej też zaczyna się każde otwarcie aplikacji. Kopia jest tylko do odczytu – serwer i tak sprawdza każdą zmianę.
 */
import type { ApiError } from "./api";
import { isRetryable } from "./retry";

export const LEAGUE_CACHE_KEY = "dart:leagueCache";
const VERSION = 1;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export interface CachedLeague<T> {
  data: T;
  savedAt: number;
}

export function saveLeagueCache<T>(data: T, now = Date.now(), store: StorageLike | null = storage()) {
  try {
    store?.setItem(LEAGUE_CACHE_KEY, JSON.stringify({ v: VERSION, savedAt: now, data }));
  } catch {
    // Pełna pamięć albo tryb prywatny: bez kopii też działa.
  }
}

export function loadLeagueCache<T>(store: StorageLike | null = storage()): CachedLeague<T> | null {
  try {
    const raw = store?.getItem(LEAGUE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.v !== VERSION || typeof parsed.savedAt !== "number" || !parsed.data || typeof parsed.data !== "object")
      return null;
    return { data: parsed.data as T, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export type LoadState<T> =
  | { status: "loading" }
  /**
   * `offlineSince`: serwer chwilowo nie odpowiada – pokazujemy dane z tej chwili (ms).
   * `cached`: dane z kopii w telefonie, serwer jeszcze ich nie potwierdził.
   */
  | { status: "ready"; data: T; offlineSince?: number; cached?: boolean }
  | { status: "error"; message: string; noDatabase: boolean };

/**
 * Stan na otwarcie aplikacji: ostatnia znana liga od razu, zanim odpowie serwer.
 * Bez ligi w kopii czekamy na serwer, żeby nie mignęło „załóż ligę”.
 */
export function stateFromCache<T extends { me: unknown }>(
  prev: LoadState<T>,
  cached: CachedLeague<Partial<T>> | null,
  empty: T,
): LoadState<T> {
  if (prev.status !== "loading" || !cached?.data.me) return prev;
  return { status: "ready", data: { ...empty, ...cached.data }, cached: true };
}

/**
 * Stan po nieudanym wczytaniu: już pokazane dane zostają (z oznaczeniem „bez
 * połączenia”), bez nich – lokalna kopia, a dopiero na końcu ekran błędu.
 */
export function stateAfterFailure<T extends object>(
  prev: LoadState<T>,
  err: ApiError,
  cached: CachedLeague<Partial<T>> | null,
  empty: T,
  now = Date.now(),
): LoadState<T> {
  const noDatabase = err.code === "no_database";
  if (!noDatabase && isRetryable(err)) {
    if (prev.status === "ready") return { ...prev, offlineSince: prev.offlineSince ?? now };
    if (cached) return { status: "ready", data: { ...empty, ...cached.data }, offlineSince: cached.savedAt, cached: true };
  }
  if (prev.status === "ready" && !noDatabase) return prev;
  return { status: "error", message: err.message, noDatabase };
}
