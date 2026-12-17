"use client";

import { useCallback, useSyncExternalStore } from "react";
import { isGameState } from "./engine";
import { applyTheme, isTheme, THEME_KEY, type Theme } from "../theme";
import { applyFestive, FESTIVE_KEY, isFestiveOn, type FestivePref } from "../festive";
import type { GameState } from "./types";
import type { TrainingState } from "../training";

/**
 * Bieżąca gra trzymana w localStorage telefonu, żeby odświeżenie strony
 * lub zablokowanie ekranu nie kasowało wyników. Zakończona gra
 * trafia do bazy ligi.
 */
const GAME_KEY = "dart:game";
const PLAYERS_KEY = "dart:lastPlayerIds";
const SEEN_KEY = "dart:seenFinished";

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string): T | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {}
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value: T | null = null;
  try {
    value = raw ? (JSON.parse(raw) as T) : null;
  } catch {}
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** undefined = jeszcze nie wczytano (renderowanie na serwerze). */
function useStored<T>(key: string): [T | null | undefined, (v: T | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read<T>(key),
    () => undefined,
  );
  const set = useCallback((v: T | null) => write(key, v), [key]);
  return [value, set];
}

export function useStoredGame(): [GameState | null | undefined, (v: GameState | null) => void] {
  const [raw, set] = useStored<unknown>(GAME_KEY);
  // Zapis ze starszej wersji aplikacji traktujemy jak brak gry.
  const game = raw === undefined ? undefined : isGameState(raw) ? raw : null;
  return [game, set as (v: GameState | null) => void];
}
/** Usuwa grę z telefonu, o ile to wciąż ta sama gra (np. anulowana na innym telefonie). */
export function clearStoredGame(id: string) {
  const raw = read<unknown>(GAME_KEY);
  if (isGameState(raw) && raw.id === id) write(GAME_KEY, null);
}
/**
 * Trwający trening solo. Żyje w telefonie (działa bez sieci), a kopia w toku jest
 * synchronizowana z serwerem, żeby dało się go dokończyć na innym urządzeniu gracza.
 */
export interface StoredTraining {
  id: string;
  state: TrainingState;
  /** Wersja z serwera, na której opierają się zmiany (null = serwer nie miał treningu). Brak = zapis sprzed synchronizacji. */
  base?: { id: string; rev: number } | null;
  /** Zmiany tego urządzenia, których serwer jeszcze nie ma. */
  dirty?: boolean;
  /** Trening zmienił się też na innym urządzeniu – czekamy na wybór gracza (server null = tam zakończony/przerwany). */
  conflict?: { server: { id: string; state: TrainingState; rev: number; updatedAt: number } | null };
}
export const TRAINING_KEY = "dart:training";
export const useStoredTraining = () => useStored<StoredTraining>(TRAINING_KEY);
export const readStoredTraining = () => read<StoredTraining>(TRAINING_KEY);
export const writeStoredTraining = (v: StoredTraining | null) => write(TRAINING_KEY, v);

/** Treningi przerwane / odrzucone na tym urządzeniu, których serwer może jeszcze nie skasować (brak sieci). */
const GONE_KEY = "dart:trainingGone";
export const readGoneTrainings = () => {
  const v = read<string[]>(GONE_KEY);
  return Array.isArray(v) ? v : [];
};
export const writeGoneTrainings = (ids: string[]) => write(GONE_KEY, ids.length ? ids.slice(0, 20) : null);

/** Tryby treningu, których zasady ktoś już widział (przy pierwszym razie pokazujemy je same). */
export const useSeenTrainingHelp = () => useStored<string[]>("dart:trainingHelpSeen");

/** Gracze ligi (id) z ostatniej gry na tym telefonie, w kolejności rzucania. */
export const useLastPlayerIds = () => useStored<string[]>(PLAYERS_KEY);

/** Zakończone gry innych, których wynik ten telefon już obejrzał (chowamy baner). */
export function useSeenFinished(): [string[], (id: string) => void] {
  const [raw, set] = useStored<string[]>(SEEN_KEY);
  const seen = Array.isArray(raw) ? raw : [];
  const add = useCallback(
    (id: string) => {
      const prev = read<string[]>(SEEN_KEY);
      const list = Array.isArray(prev) ? prev : [];
      if (!list.includes(id)) set([id, ...list].slice(0, 20));
    },
    [set],
  );
  return [seen, add];
}

/** Wybrany motyw (domyślnie systemowy). Zmiana od razu przełącza wygląd. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [raw, set] = useStored<Theme>(THEME_KEY);
  const theme = isTheme(raw) ? raw : "system";
  const setTheme = useCallback(
    (t: Theme) => {
      applyTheme(t);
      set(t);
    },
    [set],
  );
  return [theme, setTheme];
}

/** Komunikat głosowy po serii – ustawienie tego telefonu (to on stoi przy tablicy). */
/** Motyw świąteczny na tym telefonie: "auto" (1.12–6.01) albo "off". Zmiana od razu przełącza wygląd. */
export function useFestivePref(): [FestivePref, (p: FestivePref) => void] {
  const [raw, set] = useStored<FestivePref>(FESTIVE_KEY);
  const pref: FestivePref = raw === "off" ? "off" : "auto";
  const setPref = useCallback(
    (p: FestivePref) => {
      applyFestive(isFestiveOn(new Date(), p));
      set(p);
    },
    [set],
  );
  return [pref, setPref];
}

const VOICE_KEY = "dart:voice";

export function useVoice(): [boolean, (on: boolean) => void] {
  const [raw, set] = useStored<boolean>(VOICE_KEY);
  return [raw === true, (on) => set(on)];
}

/** Wpisywanie wyników głosem na tym telefonie (Opcje) – domyślnie wyłączone. */
const VOICE_INPUT_KEY = "dart:voiceInput";
export function useVoiceInput(): [boolean, (on: boolean) => void] {
  const [raw, set] = useStored<boolean>(VOICE_INPUT_KEY);
  return [raw === true, (on) => set(on)];
}

/** Potwierdzanie serii z głosu także słowem „tak” (obok przycisku) – domyślnie włączone. */
const VOICE_CONFIRM_KEY = "dart:voiceConfirm";
export function useVoiceConfirm(): [boolean, (on: boolean) => void] {
  const [raw, set] = useStored<boolean>(VOICE_CONFIRM_KEY);
  return [raw !== false, (on) => set(on)];
}

/**
 * Gra, w której liczący przełączył się z głosu na wpisywanie ręczne
 * („⌨️ Ręcznie”). Dotyczy tylko tej gry – następna znowu zaczyna z głosem.
 */
export const useVoiceOffGame = () => useStored<string>("dart:voiceOffGame");

/** Jak ten telefon wpisuje punkty w grach 1 na 1 (każdy gracz wybiera u siebie). */
export const useDuelEntryMode = () => useStored<"sum" | "darts">("dart:duelEntry");

/** Jak to urządzenie wpisuje pojedyncze rzutki: przyciski pól 1–20 albo klikalna tarcza. */
export type DartInput = "pad" | "board";
const DART_INPUT_KEY = "dart:dartInput";

/** Domyślnie tarcza na dużym ekranie (od 768 px – tablet, komputer), przyciski na telefonie. */
export function defaultDartInput(width: number): DartInput {
  return width >= 768 ? "board" : "pad";
}

/**
 * Wybór tego urządzenia (Opcje). Bez wyboru – wg szerokości ekranu.
 * Przed wczytaniem (serwer) zwraca null, żeby nie mignęły złe przyciski.
 */
export function useDartInput(): [DartInput | null, (v: DartInput) => void] {
  const [raw, set] = useStored<DartInput>(DART_INPUT_KEY);
  const value: DartInput | null =
    raw === undefined ? null : raw === "pad" || raw === "board" ? raw : defaultDartInput(window.innerWidth);
  return [value, set];
}
