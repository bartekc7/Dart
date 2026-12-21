import { ranking, rankingWithTrend, type GameRecord, type RankingRow } from "./history";
import { daysLeft as daysLeftInMonth, monthKey } from "./monthly";

/**
 * Sezony ligi: jeden kwartał = jeden sezon (czas polski). Ranking na ekranie
 * głównym liczy wszystkie gry bieżącego sezonu; nowy sezon zaczyna się od zera,
 * a poprzednie zostają w archiwum (liczone z historii gier, bez osobnej tabeli).
 */

/** Klucz sezonu („2026-4” = IV kwartał 2026) w czasie polskim. */
export function seasonKey(at: string | Date): string {
  const [y, m] = monthKey(at).split("-").map(Number);
  return `${y}-${Math.ceil(m / 3)}`;
}

const ROMAN = ["I", "II", "III", "IV"];
const MONTHS = ["styczeń–marzec", "kwiecień–czerwiec", "lipiec–wrzesień", "październik–grudzień"];

function split(key: string): [number, number] {
  const [y, q] = key.split("-").map(Number);
  return [y, q];
}

/** „Sezon IV 2026”. */
export function seasonTitle(key: string): string {
  const [y, q] = split(key);
  return `Sezon ${ROMAN[q - 1]} ${y}`;
}

/** „październik–grudzień”. */
export function seasonMonths(key: string): string {
  return MONTHS[split(key)[1] - 1];
}

/** Ile dni zostało do końca sezonu (wliczając dzisiaj). */
export function seasonDaysLeft(now: Date): number {
  const [y, m] = monthKey(now).split("-").map(Number);
  const lastMonth = Math.ceil(m / 3) * 3;
  let days = daysLeftInMonth(now);
  for (let mm = m + 1; mm <= lastMonth; mm++) days += new Date(Date.UTC(y, mm, 0)).getUTCDate();
  return days;
}

export interface SeasonSummary {
  key: string;
  /** Gry ligi w sezonie. */
  games: number;
  /** Sezon się skończył (ranking jest ostateczny). */
  done: boolean;
  rows: RankingRow[];
}

const valid = (g: GameRecord) => g.results.length > 1;

/** Ranking bieżącego sezonu (wszystkie jego gry) ze zmianą pozycji po ostatniej grze. */
export function seasonRanking(history: GameRecord[], now: Date = new Date()): { rows: RankingRow[]; games: number } {
  const key = seasonKey(now);
  const games = history.filter((g) => valid(g) && seasonKey(g.finishedAt) === key);
  return { rows: rankingWithTrend(games, Infinity), games: games.length };
}

/** Wszystkie sezony z grami, od najnowszego. `history` od najnowszej gry. */
export function computeSeasons(history: GameRecord[], now: Date = new Date()): SeasonSummary[] {
  const current = seasonKey(now);
  const bySeason = new Map<string, GameRecord[]>();
  for (const g of history.filter(valid)) {
    const key = seasonKey(g.finishedAt);
    bySeason.set(key, [...(bySeason.get(key) ?? []), g]);
  }
  return [...bySeason.entries()]
    .sort(([a], [b]) => {
      const [ya, qa] = split(a);
      const [yb, qb] = split(b);
      return yb - ya || qb - qa;
    })
    .map(([key, games]) => ({
      key,
      games: games.length,
      done: key !== current,
      rows: key === current ? rankingWithTrend(games, Infinity) : ranking(games, Infinity),
    }));
}
