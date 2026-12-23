import type { Bracket, BracketMatch } from "./bracket";
import type { PlayerId } from "./types";

/*
 * Turniej „Każdy z każdym”: każda para gra jeden mecz.
 * - Terminarz wynika z wylosowanej kolejności graczy: w kolejce każdy gra najwyżej raz,
 *   a przy nieparzystej liczbie osób jedna pauzuje. Mecze można grać w dowolnej kolejności.
 * - O miejscu decydują kolejno: wygrane, mecze między remisującymi, średnia na serię w turnieju.
 */

export const MAX_ROUND_ROBIN_PLAYERS = 10;

export const roundRobinMatches = (players: number) => (players * (players - 1)) / 2;

/** Terminarz w tym samym kształcie co drabinka, tylko wszyscy gracze są znani od początku. */
export function roundRobinOf(players: PlayerId[], winners: ReadonlyMap<number, PlayerId>): Bracket {
  // Metoda kołowa: pierwszy stoi w miejscu, reszta przesuwa się co kolejkę o jedno miejsce.
  const seats: (PlayerId | null)[] = players.length % 2 ? [...players, null] : [...players];
  const n = seats.length;
  const rounds: Bracket["rounds"] = [];
  let no = 0;
  for (let r = 0; r < n - 1; r++) {
    const matches: BracketMatch[] = [];
    for (let i = 0; i < n / 2; i++) {
      const [a, b] = [seats[i], seats[n - 1 - i]];
      if (a === null || b === null) continue;
      const won = winners.get(++no);
      matches.push({ no, a: { player: a }, b: { player: b }, winner: won === a || won === b ? won : null });
    }
    rounds.push({ name: `Kolejka ${r + 1}`, matches, bye: null });
    seats.splice(1, 0, seats.pop()!);
  }
  return { rounds, champion: null };
}

/** Punkty i serie gracza w jednym meczu (walkower ich nie ma). */
export interface MatchScore {
  id: PlayerId;
  points: number;
  series: number;
}

export interface TableRow {
  id: PlayerId;
  place: number;
  wins: number;
  losses: number;
  /** Średnia na serię w turnieju; null, dopóki nie rzucał. */
  average: number | null;
}

/** Tabela turnieju, także w trakcie. Zupełny remis to wspólne miejsce. */
export function roundRobinTable(players: PlayerId[], schedule: Bracket, scores: MatchScore[]): TableRow[] {
  const played = schedule.rounds.flatMap((r) => r.matches).filter((m) => m.winner !== null);
  const averageOf = (id: PlayerId) => {
    const mine = scores.filter((s) => s.id === id);
    const series = mine.reduce((n, s) => n + s.series, 0);
    return series ? mine.reduce((n, s) => n + s.points, 0) / series : null;
  };
  const averages = new Map(players.map((id) => [id, averageOf(id)]));

  /** Dzieli graczy na grupy od najlepszej według podanej wartości. */
  const split = (ids: PlayerId[], value: (id: PlayerId) => number) =>
    [...new Set(ids.map(value))].sort((a, b) => b - a).map((v) => ids.filter((id) => value(id) === v));
  const winsWithin = (ids: PlayerId[]) => (id: PlayerId) => played.filter((m) => m.winner === id && ids.includes(m.a.player!) && ids.includes(m.b.player!)).length;
  /** Liczy wygrane w coraz mniejszej grupie, a gdy już nic nie rozdzielają, średnią. */
  const rank = (ids: PlayerId[]): PlayerId[][] => {
    if (ids.length < 2) return [ids];
    const groups = split(ids, winsWithin(ids));
    return groups.length > 1 ? groups.flatMap(rank) : split(ids, (id) => averages.get(id) ?? -1);
  };

  const rows: TableRow[] = [];
  for (const group of rank(players)) {
    const place = rows.length + 1;
    for (const id of group) {
      const mine = played.filter((m) => m.a.player === id || m.b.player === id);
      const wins = mine.filter((m) => m.winner === id).length;
      rows.push({ id, place, wins, losses: mine.length - wins, average: averages.get(id)! });
    }
  }
  return rows;
}
