import type { Turn } from "./types";

/**
 * „Gracz miesiąca” i „Rozczarowanie miesiąca” liczone z historii gier ligi
 * (bez osobnej tabeli). Miesiące w czasie polskim. Zasady:
 * - porównujemy średnią na serię gracza w miesiącu z jego normą – średnią
 *   ze wszystkich jego wcześniejszych gier ligowych (jak w „Formie gracza”:
 *   przekroczenia się nie liczą),
 * - walczą gracze z co najmniej MIN_MONTH_GAMES grami w miesiącu
 *   i MIN_HISTORY_GAMES grami wcześniej,
 * - Gracz miesiąca = największy wzrost (od +10%), Rozczarowanie = największy
 *   spadek (od −10%); bez takich zmian – bez wyróżnienia; równa zmiana = dzielone,
 * - wyróżnienia przyznaje się po końcu miesiąca (w trakcie: „na razie”).
 */

export const MONTH_TZ = "Europe/Warsaw";
/** Najmniej gier gracza w miesiącu. */
export const MIN_MONTH_GAMES = 3;
/** Najmniej wcześniejszych gier gracza (z nich liczymy normę). */
export const MIN_HISTORY_GAMES = 5;
/** Zmiana względem normy, od której gra jest „wyraźnie” lepsza/gorsza. */
export const MONTH_THRESHOLD = 0.1;
/** Ile dni nowego miesiąca ekran główny pokazuje wyróżnionych z poprzedniego. */
export const CELEBRATE_DAYS = 7;

export interface MonthGame {
  finishedAt: string;
  results: { memberId: string; place: number }[];
  turns: Turn[];
}

export interface MonthRow {
  memberId: string;
  /** Gry w miesiącu. */
  games: number;
  /** Średnia na serię w miesiącu (bez przekroczeń). */
  avg: number;
  /** Norma: średnia ze wszystkich wcześniejszych gier; null = za mało wcześniejszych gier. */
  norm: number | null;
  /** Zmiana względna (0,18 = +18%); null, gdy nie da się porównać. */
  change: number | null;
  /** Czy walczy o wyróżnienia (dość gier w miesiącu i wcześniej). */
  qualified: boolean;
}

export interface MonthSummary {
  /** „2026-12”. */
  key: string;
  games: number;
  /** Miesiąc się skończył – wyróżnienia przyznane na stałe. */
  done: boolean;
  /** Najpierw porównywalni (od największego wzrostu), potem pozostali. */
  rows: MonthRow[];
  /** Gracz(e) miesiąca – największy wzrost (pusto = brak wyróżnienia). */
  best: string[];
  /** Rozczarowanie miesiąca – największy spadek (pusto = brak). */
  worst: string[];
}

const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: MONTH_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

function parts(date: Date) {
  const p = Object.fromEntries(keyFmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day) };
}

/** Klucz miesiąca („2026-12”) w czasie polskim. */
export function monthKey(at: string | Date): string {
  const { year, month } = parts(typeof at === "string" ? new Date(at) : at);
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Dzień miesiąca w czasie polskim. */
export function dayOfMonth(at: Date): number {
  return parts(at).day;
}

/** Poprzedni miesiąc: „2026-01” → „2025-12”. */
export function prevMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Ile dni zostało do końca miesiąca (wliczając dzisiaj). */
export function daysLeft(now: Date): number {
  const { year, month, day } = parts(now);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return last - day + 1;
}

const NOMINATIVE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
const GENITIVE = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];

/** „Grudzień 2026”. */
export function monthTitle(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const n = NOMINATIVE[m - 1];
  return `${n[0].toUpperCase()}${n.slice(1)} ${y}`;
}

/** „grudnia” – do „Gracz grudnia”. */
export function monthGenitive(key: string): string {
  return GENITIVE[Number(key.split("-")[1]) - 1];
}

/** Zmiana w procentach do wyświetlenia: „+18%”, „−12%”. */
export function formatChange(change: number): string {
  const pct = Math.round(change * 100);
  return pct > 0 ? `+${pct}%` : pct < 0 ? `−${-pct}%` : "0%";
}

interface Tally {
  games: number;
  series: number;
  points: number;
}

/** Podsumowania miesięcy od najnowszego. Gry solo (jeden gracz) pomijamy. */
export function computeMonths(games: MonthGame[], now: Date = new Date()): MonthSummary[] {
  const current = monthKey(now);
  const byMonth = new Map<string, MonthGame[]>();
  for (const g of games.filter((x) => x.results.length > 1)) {
    const k = monthKey(g.finishedAt);
    byMonth.set(k, [...(byMonth.get(k) ?? []), g]);
  }

  // Wszystko, co gracz rzucił przed danym miesiącem (do normy).
  const history = new Map<string, Tally>();
  const out: MonthSummary[] = [];
  for (const [key, list] of [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const month = new Map<string, Tally>();
    for (const g of list) {
      for (const r of g.results) {
        const t = month.get(r.memberId) ?? { games: 0, series: 0, points: 0 };
        t.games++;
        for (const turn of g.turns ?? []) {
          if (turn.playerId !== r.memberId || turn.bust) continue;
          t.series++;
          t.points += turn.scored;
        }
        month.set(r.memberId, t);
      }
    }

    const rows: MonthRow[] = [...month.entries()].map(([memberId, t]) => {
      const was = history.get(memberId);
      const avg = t.series ? t.points / t.series : 0;
      const norm = was && was.games >= MIN_HISTORY_GAMES && was.series ? was.points / was.series : null;
      const change = norm && t.series ? avg / norm - 1 : null;
      return { memberId, games: t.games, avg, norm, change, qualified: change !== null && t.games >= MIN_MONTH_GAMES };
    });
    const fighting = rows.filter((r) => r.qualified).sort((a, b) => b.change! - a.change!);
    const rest = rows.filter((r) => !r.qualified).sort((a, b) => b.games - a.games || b.avg - a.avg);

    // Zaokrąglamy do pełnego procenta – tak jak widać na ekranie – żeby remis był czytelny.
    const pct = (r: MonthRow) => Math.round(r.change! * 100);
    const top = fighting[0];
    const bottom = fighting[fighting.length - 1];
    const limit = Math.round(MONTH_THRESHOLD * 100);
    const best = top && pct(top) >= limit ? fighting.filter((r) => pct(r) === pct(top)).map((r) => r.memberId) : [];
    const worst =
      bottom && pct(bottom) <= -limit
        ? fighting.filter((r) => pct(r) === pct(bottom)).map((r) => r.memberId)
        : [];

    for (const [memberId, t] of month) {
      const was = history.get(memberId) ?? { games: 0, series: 0, points: 0 };
      history.set(memberId, { games: was.games + t.games, series: was.series + t.series, points: was.points + t.points });
    }

    out.push({ key, games: list.length, done: key < current, rows: [...fighting, ...rest], best, worst });
  }
  return out.reverse();
}

/** Wyróżnienia gracza w zakończonych miesiącach (klucze miesięcy, od najnowszego). */
export function titlesOf(months: MonthSummary[], memberId: string): { best: string[]; worst: string[] } {
  const done = months.filter((m) => m.done);
  return {
    best: done.filter((m) => m.best.includes(memberId)).map((m) => m.key),
    worst: done.filter((m) => m.worst.includes(memberId)).map((m) => m.key),
  };
}

/** Wyróżniony gracz ze zmianą (do karty na ekranie głównym). */
export interface Pick {
  memberId: string;
  change: number;
}

/** Co pokazać na ekranie głównym. */
export type MonthCard =
  | { kind: "done"; key: string; best: Pick[]; worst: Pick[] }
  | { kind: "race"; key: string; best: Pick[]; worst: Pick[]; daysLeft: number }
  | { kind: "empty"; key: string; daysLeft: number };

function picks(m: MonthSummary, ids: string[]): Pick[] {
  return ids.map((id) => ({ memberId: id, change: m.rows.find((r) => r.memberId === id)!.change! }));
}

/**
 * Karta na ekranie głównym: przez pierwszy tydzień miesiąca wyróżnieni z poprzedniego,
 * potem (albo gdy ich nie było) kto prowadzi w bieżącym.
 */
export function homeCard(months: MonthSummary[], now: Date = new Date()): MonthCard {
  const key = monthKey(now);
  const last = months.find((m) => m.key === prevMonth(key));
  if (dayOfMonth(now) <= CELEBRATE_DAYS && last && (last.best.length || last.worst.length))
    return { kind: "done", key: last.key, best: picks(last, last.best), worst: picks(last, last.worst) };
  const cur = months.find((m) => m.key === key);
  const left = daysLeft(now);
  if (cur && (cur.best.length || cur.worst.length))
    return { kind: "race", key, best: picks(cur, cur.best), worst: picks(cur, cur.worst), daysLeft: left };
  return { kind: "empty", key, daysLeft: left };
}
