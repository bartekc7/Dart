import { bracketOf, bracketPlaces, MAX_TOURNAMENT_PLAYERS, type Bracket } from "./bracket";
import { MAX_ROUND_ROBIN_PLAYERS, roundRobinOf, roundRobinTable, type MatchScore } from "./roundRobin";
import type { PlayerId } from "./types";

/* Rodzaje turniejów. Oba mają ten sam terminarz (rundy z meczami), różnią się tym, kto z kim gra i jak liczy się miejsca. */

export type TournamentKind = "bracket" | "roundrobin";

export const TOURNAMENT_KINDS: Record<TournamentKind, { name: string; rules: string; maxPlayers: number }> = {
  bracket: {
    name: "Drabinka",
    rules: "Losowe pary grają mecze, przegrany odpada. Przy nieparzystej liczbie jedna osoba dostaje Dziką Kartę i przechodzi bez meczu.",
    maxPlayers: MAX_TOURNAMENT_PLAYERS,
  },
  roundrobin: {
    name: "Każdy z każdym",
    rules: "Każda para gra jeden mecz. Decydują wygrane, potem bezpośredni mecz i średnia na serię.",
    maxPlayers: MAX_ROUND_ROBIN_PLAYERS,
  },
};

export interface TournamentScore {
  no: number;
  winner: PlayerId;
  scores: MatchScore[];
}

export function scheduleOf(kind: TournamentKind, players: PlayerId[], results: TournamentScore[]): Bracket {
  return (kind === "bracket" ? bracketOf : roundRobinOf)(players, new Map(results.map((r) => [r.no, r.winner])));
}

/** Czy rozegrano wszystkie mecze. */
export function isComplete(schedule: Bracket): boolean {
  return schedule.rounds.every((r) => r.matches.every((m) => m.winner !== null));
}

/** Miejsca po ostatnim meczu; pusto, dopóki turniej trwa. */
export function finalPlaces(kind: TournamentKind, players: PlayerId[], results: TournamentScore[]): Map<PlayerId, number> {
  const schedule = scheduleOf(kind, players, results);
  if (kind === "bracket") return bracketPlaces(schedule);
  if (!isComplete(schedule)) return new Map();
  return new Map(roundRobinTable(players, schedule, results.flatMap((r) => r.scores)).map((r) => [r.id, r.place]));
}
