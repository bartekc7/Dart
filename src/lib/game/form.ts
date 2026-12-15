/**
 * Forma gracza: czy w ostatnich grach rzuca lepiej, czy gorzej niż zwykle.
 * Liczona z historii gier (bez osobnej tabeli). Bez Reacta i bez bazy.
 *
 * - Norma = średnia punktów na serię ze wszystkich dotychczasowych gier.
 * - Forma = średnia na serię z 5 ostatnich gier.
 * - Różnica od ±10% = „lepiej niż zwykle” / „słabszy okres”, mniej = „jak zwykle”.
 * - Serie za dużo (przekroczenia) się nie liczą – ani punkty, ani sama seria.
 *   Przekroczenie zdarza się przy kończeniu, a nie przy „rzucaniu punktów”,
 *   więc liczone jako 0 przypadkowo zaniżałoby formę.
 */
import type { Turn } from "./types";

/** Z ilu ostatnich gier liczymy formę. */
export const FORM_RECENT = 5;
/** Ile ostatnich gier pokazujemy na wykresie. */
export const FORM_BARS = 10;
/** Od ilu gier pokazujemy formę. */
export const FORM_MIN_GAMES = 8;
/** Zmiana względem normy, od której gra jest „lepsza” albo „słabsza” niż zwykle. */
export const FORM_THRESHOLD = 0.1;

/** Jedna gra gracza do liczenia formy. */
export interface FormGame {
  /** Kiedy skończona (ms) – do ustawienia gier w kolejności. */
  at: number;
  /** Punkty z zaliczonych serii (bez przekroczeń). */
  points: number;
  /** Liczba zaliczonych serii (bez przekroczeń). */
  series: number;
}

export type FormDirection = "up" | "down" | "flat";

export type PlayerForm =
  | { ready: false; games: number; needed: number }
  | {
      ready: true;
      direction: FormDirection;
      /** Z ilu gier policzona norma (wszystkie gry gracza). */
      games: number;
      /** Średnia na serię ze wszystkich gier. */
      norm: number;
      /** Średnia na serię z ostatnich FORM_RECENT gier. */
      recent: number;
      /** Ile gier składa się na `recent`. */
      recentGames: number;
      /** Zmiana względna (0,16 = +16%), null gdy norma to 0. */
      change: number | null;
      /**
       * Średnia na serię w ostatnich grach, od najstarszej (do wykresu).
       * Bez dat, rywali i wyników – gry 1 na 1 są prywatne,
       * a karta gracza jest widoczna dla całej ligi.
       */
      bars: number[];
    };

/** Gra gracza do formy: punkty i serie bez przekroczeń; null, gdy nie ma żadnej zaliczonej serii. */
export function formGame(turns: Turn[], playerId: string, at: number): FormGame | null {
  let series = 0;
  let points = 0;
  for (const t of turns) {
    if (t.playerId !== playerId || t.bust) continue;
    series++;
    points += t.scored;
  }
  return series ? { at, points, series } : null;
}

/** Średnia na serię z kilku gier (każda seria waży tyle samo). */
function perSeries(games: FormGame[]): number {
  const series = games.reduce((s, g) => s + g.series, 0);
  return series ? games.reduce((s, g) => s + g.points, 0) / series : 0;
}

/** Forma z gier gracza (w dowolnej kolejności). */
export function computeForm(all: FormGame[]): PlayerForm {
  const games = [...all].sort((a, b) => a.at - b.at);
  if (games.length < FORM_MIN_GAMES) return { ready: false, games: games.length, needed: FORM_MIN_GAMES };
  const last = games.slice(-FORM_RECENT);
  const norm = perSeries(games);
  const recent = perSeries(last);
  const change = norm > 0 ? (recent - norm) / norm : null;
  let direction: FormDirection = "flat";
  if (change === null) direction = recent > 0 ? "up" : "flat";
  // Mała poprawka na błędy zaokrągleń, żeby równe 10% liczyło się jako zmiana.
  else if (change >= FORM_THRESHOLD - 1e-9) direction = "up";
  else if (change <= -FORM_THRESHOLD + 1e-9) direction = "down";
  return {
    ready: true,
    direction,
    games: games.length,
    norm,
    recent,
    recentGames: last.length,
    change,
    bars: games.slice(-FORM_BARS).map((g) => g.points / g.series),
  };
}
