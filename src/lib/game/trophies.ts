import { placeRows } from "./gala";
import { ranking } from "./history";
import { seasonKey } from "./seasons";
import type { Turn } from "./types";

/**
 * Trofea sezonu w gablocie na karcie gracza. Liczone z historii gier, bez osobnej
 * tabeli, i tylko za zakończone sezony (wcześniej wynik może się jeszcze zmienić).
 */

export interface TrophyGame {
  finishedAt: string;
  target: number;
  turns: Turn[];
  results: { memberId: string; place: number }[];
}

export type TrophyKind = "gold" | "boot" | "rocket" | "flash" | "streak";

export interface Trophy {
  kind: TrophyKind;
  /** Za co, np. „seria 140”. */
  detail: string;
}

export interface SeasonTrophies {
  season: string;
  trophies: Trophy[];
}

export const TROPHIES: Record<TrophyKind, { icon: string; title: string }> = {
  gold: { icon: "🏆", title: "Złota Rzutka" },
  boot: { icon: "👟", title: "Złoty But" },
  rocket: { icon: "🚀", title: "Rakieta sezonu" },
  flash: { icon: "⚡", title: "Błyskawica" },
  streak: { icon: "🔥", title: "Passa sezonu" },
};

/** Passa to co najmniej tyle wygranych z rzędu. */
const MIN_STREAK = 2;

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** W ilu seriach gracz zszedł do celu (null, gdy zapis tego nie pokazuje). */
function seriesToFinish(game: TrophyGame, memberId: string): number | null {
  let series = 0;
  let sum = 0;
  for (const t of game.turns) {
    if (t.playerId !== memberId) continue;
    series++;
    if (!t.bust) sum += t.scored;
    if (sum === game.target) return series;
  }
  return null;
}

/**
 * Trofea gracza w jednym sezonie (`games` od najstarszej). Złotą Rzutkę i Złotego Buta
 * przy remisie dostają wszyscy; pozostałe ten, kto dokonał tego pierwszy
 * (tak samo jak „Rakieta sezonu” w gali).
 */
function trophiesOf(games: TrophyGame[], me: string): Trophy[] {
  const out: Trophy[] = [];
  const rows = placeRows(
    ranking(
      games.map((g, i) => ({
        id: String(i),
        finishedAt: g.finishedAt,
        target: g.target,
        results: g.results.map((r) => ({ id: r.memberId, name: "", place: r.place })),
      })),
      Infinity,
    ),
  );
  const mine = rows.find((r) => r.id === me);
  if (!mine) return out;
  if (mine.place === 1) out.push({ kind: "gold", detail: "1. miejsce w sezonie" });
  if (mine.wins > 0 && mine.wins === Math.max(...rows.map((r) => r.wins)))
    out.push({ kind: "boot", detail: `${mine.wins} ${plural(mine.wins, "wygrana", "wygrane", "wygranych")}` });

  // „Najszybsza wygrana” tylko przy najczęściej granym celu, bo 101 i 501 się nie porównuje.
  const targets = new Map<number, number>();
  for (const g of games) targets.set(g.target, (targets.get(g.target) ?? 0) + 1);
  const [[target]] = [...targets].sort((a, b) => b[1] - a[1]);

  let best: { memberId: string; value: number } | undefined;
  let fast: { memberId: string; value: number } | undefined;
  let streak: { memberId: string; value: number } | undefined;
  const runs = new Map<string, number>();
  for (const g of games) {
    for (const r of g.results) {
      const run = r.place === 1 ? (runs.get(r.memberId) ?? 0) + 1 : 0;
      runs.set(r.memberId, run);
      if (run >= MIN_STREAK && run > (streak?.value ?? 0)) streak = { memberId: r.memberId, value: run };
      if (r.place !== 1 || g.target !== target) continue;
      const n = seriesToFinish(g, r.memberId);
      if (n !== null && (!fast || n < fast.value)) fast = { memberId: r.memberId, value: n };
    }
    for (const t of g.turns) {
      if (t.bust || t.scored <= (best?.value ?? 0)) continue;
      if (g.results.some((r) => r.memberId === t.playerId)) best = { memberId: t.playerId, value: t.scored };
    }
  }
  if (best?.memberId === me) out.push({ kind: "rocket", detail: `seria ${best.value}` });
  if (fast?.memberId === me)
    out.push({ kind: "flash", detail: `${target} w ${fast.value} ${plural(fast.value, "serię", "serie", "serii")}` });
  if (streak?.memberId === me)
    out.push({ kind: "streak", detail: `${streak.value} ${plural(streak.value, "wygrana", "wygrane", "wygranych")} z rzędu` });
  return out;
}

/** Trofea gracza ze wszystkich zakończonych sezonów, od najnowszego. `games` od najstarszej. */
export function seasonTrophies(games: TrophyGame[], me: string, now: Date = new Date()): SeasonTrophies[] {
  const current = seasonKey(now);
  const bySeason = new Map<string, TrophyGame[]>();
  for (const g of games) {
    const key = seasonKey(g.finishedAt);
    if (key >= current || g.results.length < 2) continue;
    bySeason.set(key, [...(bySeason.get(key) ?? []), g]);
  }
  return [...bySeason]
    .map(([season, list]) => ({ season, trophies: trophiesOf(list, me) }))
    .filter((s) => s.trophies.length > 0)
    .reverse();
}
