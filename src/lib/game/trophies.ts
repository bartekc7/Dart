import { galaAwards, placeRows } from "./gala";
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

export type TrophyKind = "gold" | "boot" | "rocket" | "flash" | "streak" | "spoon" | "crown" | "wall" | "snail";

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
  spoon: { icon: "🥄", title: "Drewniana Łyżka" },
  crown: { icon: "💥", title: "Korona „za dużo”" },
  wall: { icon: "🧱", title: "Obrońca ściany" },
  snail: { icon: "🐌", title: "Ślimak sezonu" },
};

/** Passa to co najmniej tyle wygranych z rzędu. */
const MIN_STREAK = 2;
/** Łyżkę dostaje tylko ktoś z tyloma grami, żeby jeden słaby występ nie wystarczył. */
const MIN_SPOON_GAMES = 3;
const MIN_WALL = 2;
const MIN_SNAIL = 3;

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
 * Trofea gracza w jednym sezonie (`games` od najstarszej). Złotą Rzutkę, Złotego Buta
 * i Drewnianą Łyżkę przy remisie dostają wszyscy; pozostałe ten, kto dokonał tego
 * pierwszy. Rakietę i Koronę liczy gala, żeby pokazywały to samo.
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

  let fast: { memberId: string; value: number } | undefined;
  let streak: { memberId: string; value: number } | undefined;
  let snail: { memberId: string; value: number } | undefined;
  let wall: { memberId: string; value: number } | undefined;
  const runs = new Map<string, number>();
  const droughts = new Map<string, number>();
  const zeros = new Map<string, number>();
  for (const g of games) {
    for (const r of g.results) {
      const run = r.place === 1 ? (runs.get(r.memberId) ?? 0) + 1 : 0;
      runs.set(r.memberId, run);
      if (run >= MIN_STREAK && run > (streak?.value ?? 0)) streak = { memberId: r.memberId, value: run };
      const drought = r.place === 1 ? 0 : (droughts.get(r.memberId) ?? 0) + 1;
      droughts.set(r.memberId, drought);
      if (drought >= MIN_SNAIL && drought > (snail?.value ?? 0)) snail = { memberId: r.memberId, value: drought };
      if (r.place !== 1 || g.target !== target) continue;
      const n = seriesToFinish(g, r.memberId);
      if (n !== null && (!fast || n < fast.value)) fast = { memberId: r.memberId, value: n };
    }
    for (const t of g.turns) {
      if (t.bust || t.scored !== 0 || !g.results.some((r) => r.memberId === t.playerId)) continue;
      const n = (zeros.get(t.playerId) ?? 0) + 1;
      zeros.set(t.playerId, n);
      if (n >= MIN_WALL && n > (wall?.value ?? 0)) wall = { memberId: t.playerId, value: n };
    }
  }
  const awards = galaAwards(games, rows);
  const rocket = awards.find((a) => a.icon === TROPHIES.rocket.icon);
  const crown = awards.find((a) => a.icon === TROPHIES.crown.icon);
  const bestSeries = Math.max(0, ...games.flatMap((g) => g.turns.filter((t) => t.playerId === me && !t.bust).map((t) => t.scored)));
  if (rocket?.memberId === me) out.push({ kind: "rocket", detail: `seria ${bestSeries}` });
  if (fast?.memberId === me)
    out.push({ kind: "flash", detail: `${target} w ${fast.value} ${plural(fast.value, "serię", "serie", "serii")}` });
  if (streak?.memberId === me)
    out.push({ kind: "streak", detail: `${streak.value} ${plural(streak.value, "wygrana", "wygrane", "wygranych")} z rzędu` });

  // Żartobliwe, dla najsłabszych. Łyżka od czterech graczy, żeby nie trafiła na podium.
  const last = [...rows].reverse().find((r) => r.games >= MIN_SPOON_GAMES);
  if (rows.length > 3 && last && last.place > 3 && mine.games >= MIN_SPOON_GAMES && mine.place === last.place)
    out.push({ kind: "spoon", detail: "ostatnie miejsce w sezonie" });
  if (crown?.memberId === me) {
    const n = games.flatMap((g) => g.turns).filter((t) => t.playerId === me && t.bust).length;
    out.push({ kind: "crown", detail: `${n} ${plural(n, "przestrzelona seria", "przestrzelone serie", "przestrzelonych serii")}` });
  }
  if (wall?.memberId === me) out.push({ kind: "wall", detail: `${wall.value} ${plural(wall.value, "seria", "serie", "serii")} za 0` });
  if (snail?.memberId === me)
    out.push({ kind: "snail", detail: `${snail.value} ${plural(snail.value, "gra", "gry", "gier")} z rzędu bez wygranej` });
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
