import type { PlayerId } from "./types";

/*
 * Drabinka turnieju: przegrany odpada, zwycięzca przechodzi dalej.
 * - Los odbywa się raz, na starcie: `players` to wylosowana kolejność, a cała reszta z niej wynika.
 * - Przy nieparzystej liczbie osób w rundzie jedna dostaje Dziką Kartę i przechodzi bez meczu.
 *   W następnej rundzie gra jako pierwsza, a Dzika Karta przypada ostatniej parze,
 *   więc nikt nie dostanie jej dwa razy.
 */

export const MAX_TOURNAMENT_PLAYERS = 32;
export const TOURNAMENT_TARGETS = [101, 201, 301, 501];

/** Miejsce w drabince: znany gracz albo zwycięzca meczu, którego jeszcze nie rozegrano. */
export interface Slot {
  player: PlayerId | null;
  /** Numer meczu, z którego wychodzi ten gracz (brak = z losowania). */
  from?: number;
}

export interface BracketMatch {
  /** Numer meczu w turnieju, od 1. */
  no: number;
  a: Slot;
  b: Slot;
  winner: PlayerId | null;
}

export interface BracketRound {
  name: string;
  matches: BracketMatch[];
  /** Dzika Karta tej rundy. */
  bye: Slot | null;
}

export interface Bracket {
  rounds: BracketRound[];
  champion: PlayerId | null;
}

function roundName(entrants: number): string {
  if (entrants === 2) return "Finał";
  if (entrants <= 4) return entrants === 3 ? "Półfinał" : "Półfinały";
  if (entrants <= 8) return "Ćwierćfinały";
  return entrants <= 16 ? "1/8 finału" : "1/16 finału";
}

/** Cała drabinka z wylosowanej kolejności i zwycięzców meczów (numer meczu → gracz). */
export function bracketOf(players: PlayerId[], winners: ReadonlyMap<number, PlayerId>): Bracket {
  const rounds: BracketRound[] = [];
  let slots: Slot[] = players.map((player) => ({ player }));
  let no = 0;
  while (slots.length > 1) {
    const matches: BracketMatch[] = [];
    for (let i = 0; i + 1 < slots.length; i += 2) {
      const [a, b] = [slots[i], slots[i + 1]];
      const won = winners.get(++no) ?? null;
      matches.push({ no, a, b, winner: won !== null && (won === a.player || won === b.player) ? won : null });
    }
    const bye = slots.length % 2 ? slots[slots.length - 1] : null;
    rounds.push({ name: roundName(slots.length), matches, bye });
    slots = [...(bye ? [bye] : []), ...matches.map((m) => ({ player: m.winner, from: m.no }))];
  }
  return { rounds, champion: slots[0]?.player ?? null };
}

export function matchOf(bracket: Bracket, no: number): BracketMatch | null {
  return bracket.rounds.flatMap((r) => r.matches).find((m) => m.no === no) ?? null;
}

/** Czy mecz czeka na rozegranie (znamy obu graczy, nie ma wyniku). */
export function isReady(m: BracketMatch): boolean {
  return m.a.player !== null && m.b.player !== null && m.winner === null;
}

/** Mecz, w którym gra zwycięzca meczu `no` (null dla finału). */
export function nextMatch(bracket: Bracket, no: number): BracketMatch | null {
  return bracket.rounds.flatMap((r) => r.matches).find((m) => m.a.from === no || m.b.from === no) ?? null;
}

/** Miejsca końcowe: przegrani tej samej rundy dzielą miejsce (oboje z półfinałów są trzeci). Pusto, dopóki trwa turniej. */
export function bracketPlaces(bracket: Bracket): Map<PlayerId, number> {
  const places = new Map<PlayerId, number>();
  if (!bracket.champion) return places;
  places.set(bracket.champion, 1);
  for (const r of [...bracket.rounds].reverse())
    for (const m of r.matches) places.set((m.winner === m.a.player ? m.b.player : m.a.player)!, r.matches.length + (r.bye ? 1 : 0) + 1);
  return places;
}
