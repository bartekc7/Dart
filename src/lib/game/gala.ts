import type { RankingRow } from "./history";
import { monthKey } from "./monthly";
import { seasonKey } from "./seasons";
import type { Turn } from "./types";

/**
 * Gala końca sezonu (niespodzianka): od 16:00 ostatniego dnia kwartału (czas
 * polski) do 14. dnia następnego. Bez bazy i Reacta, żeby dało się testować.
 */

export const GALA_HOUR = 16;
/** Do którego dnia nowego sezonu gala pokazuje się tym, którzy jej nie widzieli. */
const GALA_LAST_DAY = 14;

function warsaw(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const [year, month] = monthKey(now).split("-").map(Number);
  return { year, month, day: get("day"), hour: get("hour") };
}

export const SEASON_LOCKED = "Sezon rozstrzygnięty. Nowe gry ligowe od jutra.";

/**
 * Sezon, który właśnie się kończy: ostatni dzień kwartału od 16:00. Wtedy pojawia
 * się gala, idzie powiadomienie i do północy nie zaczyna się nowych gier ligowych.
 */
export function endingSeason(now: Date): string | null {
  const { year, month, day, hour } = warsaw(now);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return month % 3 === 0 && day === lastDay && hour >= GALA_HOUR ? `${year}-${month / 3}` : null;
}

/** Sezon, którego galę można teraz oglądać (albo null). */
export function galaSeason(now: Date): string | null {
  const ending = endingSeason(now);
  if (ending) return ending;
  const { year, month, day } = warsaw(now);
  if (month % 3 !== 1 || day > GALA_LAST_DAY) return null;
  return month === 1 ? `${year - 1}-4` : `${year}-${(month - 1) / 3}`;
}

/** Czy galę sezonu można obejrzeć ponownie: miniony sezon albo właśnie rozstrzygnięty (nie wcześniej). */
export function galaAvailable(season: string, now: Date): boolean {
  return season < seasonKey(now) || season === endingSeason(now);
}

/** Miejsce w sezonie; gracze z identycznym wynikiem dzielą je (1, 1, 3). */
export function placeRows(rows: RankingRow[]): (RankingRow & { place: number })[] {
  const out: (RankingRow & { place: number })[] = [];
  rows.forEach((r, i) => {
    const prev = out[i - 1];
    const same = prev && prev.avgPlace === r.avgPlace && prev.wins === r.wins && prev.games === r.games;
    out.push({ ...r, place: same ? prev.place : i + 1 });
  });
  return out;
}

export interface GalaGame {
  turns: Turn[];
  results: { memberId: string; place: number }[];
  durationMs?: number | null;
}

export interface GalaAward {
  icon: string;
  title: string;
  memberId: string;
  text: string;
}

/** Dłuższe „gry” to raczej zapomniany telefon niż prawdziwa rozgrywka. */
const MAX_DURATION_MS = 3 * 60 * 60 * 1000;

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** Żartobliwe nagrody. `games` od najstarszej (przy remisie wygrywa, kto był pierwszy). */
export function galaAwards(games: GalaGame[], rows: RankingRow[]): GalaAward[] {
  let best: { memberId: string; value: number } | undefined;
  const busts = new Map<string, number>();
  let longest: { memberId: string; ms: number } | undefined;
  for (const g of games) {
    const inGame = new Set(g.results.map((r) => r.memberId));
    const winner = g.results.find((r) => r.place === 1)?.memberId;
    const ms = g.durationMs ?? 0;
    if (winner && ms > 0 && ms <= MAX_DURATION_MS && (!longest || ms > longest.ms)) longest = { memberId: winner, ms };
    for (const t of g.turns) {
      if (!inGame.has(t.playerId)) continue;
      if (t.bust) busts.set(t.playerId, (busts.get(t.playerId) ?? 0) + 1);
      else if (t.scored > (best?.value ?? 0)) best = { memberId: t.playerId, value: t.scored };
    }
  }

  const awards: GalaAward[] = [];
  if (best)
    awards.push({ icon: "🚀", title: "Rakieta sezonu", memberId: best.memberId, text: `Najwyższa seria: ${best.value}. NASA już dzwoni.` });

  const [buster] = [...busts].sort((a, b) => b[1] - a[1]);
  if (buster) {
    const [memberId, n] = buster;
    awards.push({ icon: "💥", title: "Korona „za dużo”", memberId, text: `${n} ${plural(n, "przestrzelona seria", "przestrzelone serie", "przestrzelonych serii")}. Liczy się rozmach.` });
  }

  const regular = [...rows].sort((a, b) => b.games - a.games)[0];
  if (regular?.id) {
    const n = regular.games;
    awards.push({ icon: "🪑", title: "Stały element tarczy", memberId: regular.id, text: `${n} ${plural(n, "gra", "gry", "gier")}. Czy biurko jeszcze pamięta?` });
  }

  if (longest) {
    const min = Math.max(1, Math.round(longest.ms / 60_000));
    awards.push({ icon: "🐢", title: "Thriller sezonu", memberId: longest.memberId, text: `Wygrana po ${min} min nerwów. Netflix się uczy.` });
  }

  // Dopiero od czterech graczy, żeby nie trafiło do kogoś z podium.
  const last = rows.length > 3 ? rows[rows.length - 1] : undefined;
  if (last?.id) awards.push({ icon: "🌱", title: "Największy potencjał", memberId: last.id, text: "W nowym sezonie może być już tylko lepiej." });

  return awards;
}

/** „Twój sezon w liczbach”: karty jednego gracza po gali. */
export interface SeasonWrap {
  games: number;
  wins: number;
  bestSeries: number;
  busts: number;
  /** Najczęściej trafiane pole (tylko gdy rzutki wpisywano osobno). */
  field?: { name: string; hits: number };
  /** Kto najczęściej kończył przed graczem. */
  nemesis?: { memberId: string; times: number; shared: number };
  /** Kto najczęściej kończył za graczem. */
  victim?: { memberId: string; times: number; shared: number };
}

function fieldName(f: string): string {
  if (f === "D25") return "Bull";
  if (f.startsWith("T")) return `Triple ${f.slice(1)}`;
  return f.startsWith("D") ? `Double ${f.slice(1)}` : f;
}

/** null, gdy gracz nie grał w tym sezonie. */
export function seasonWrap(games: GalaGame[], me: string): SeasonWrap | null {
  const wrap: SeasonWrap = { games: 0, wins: 0, bestSeries: 0, busts: 0 };
  const fields = new Map<string, number>();
  const others = new Map<string, { shared: number; ahead: number; behind: number }>();
  for (const g of games) {
    const mine = g.results.find((r) => r.memberId === me);
    if (!mine) continue;
    wrap.games++;
    if (mine.place === 1) wrap.wins++;
    for (const r of g.results) {
      if (r.memberId === me) continue;
      const o = others.get(r.memberId) ?? { shared: 0, ahead: 0, behind: 0 };
      o.shared++;
      if (r.place < mine.place) o.ahead++;
      if (r.place > mine.place) o.behind++;
      others.set(r.memberId, o);
    }
    for (const t of g.turns) {
      if (t.playerId !== me) continue;
      if (t.bust) wrap.busts++;
      else wrap.bestSeries = Math.max(wrap.bestSeries, t.scored);
      for (const f of t.fields ?? []) if (f !== "0") fields.set(f, (fields.get(f) ?? 0) + 1);
    }
  }
  if (!wrap.games) return null;

  const [field] = [...fields].sort((a, b) => b[1] - a[1]);
  if (field) wrap.field = { name: fieldName(field[0]), hits: field[1] };

  const top = (by: "ahead" | "behind", skip?: string) => {
    const [best] = [...others]
      .filter(([id, o]) => id !== skip && o[by] > 0)
      .sort(([, a], [, b]) => b[by] - a[by] || b[by] / b.shared - a[by] / a.shared);
    return best && { memberId: best[0], times: best[1][by], shared: best[1].shared };
  };
  wrap.nemesis = top("ahead");
  wrap.victim = top("behind", wrap.nemesis?.memberId);
  return wrap;
}
