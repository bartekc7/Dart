import { seededShuffle } from "./shuffle";
import type { GameState, Player, PlayerId, Team } from "./types";

/*
 * Wojna drużyn: równe drużyny schodzą wspólnie do zera z 201–501.
 * - Drużyny rzucają na zmianę, a w drużynie co rundę rzuca kolejna osoba.
 * - Seria większa niż wynik drużyny się nie liczy, jak w zwykłej grze.
 * - Po zwycięstwie jednej drużyny pozostałe grają dalej o kolejne miejsca.
 * `players` to gotowa kolejność rzucania (A1, B1, A2, B2, …), więc kolejkę liczy zwykły silnik gry.
 */

export const TEAM_TARGETS = [201, 301, 401, 501];
export const MIN_TEAM_PLAYERS = 4;
export const MAX_TEAM_NAME = 20;

/** Kolory drużyn i nazwy od nich (biały tekst jest na nich czytelny). */
export const TEAM_LOOKS = [
  { name: "Niebiescy", color: "#2563eb" },
  { name: "Czerwoni", color: "#dc2626" },
  { name: "Zieloni", color: "#16a34a" },
  { name: "Fioletowi", color: "#9333ea" },
  { name: "Pomarańczowi", color: "#ea580c" },
  { name: "Złoci", color: "#ca8a04" },
  { name: "Różowi", color: "#db2777" },
];

export type TeamGame = GameState & { mode: "teams"; teams: Team[] };

export function isTeamGame(game: GameState): game is TeamGame {
  return game.mode === "teams" && !!game.teams;
}

/** Na ile drużyn (od 2 osób) da się podzielić tylu graczy, np. 6 → [2, 3]; pusta lista = nie da się. */
export function teamSplits(players: number): number[] {
  if (players < MIN_TEAM_PLAYERS || players % 2) return [];
  return Array.from({ length: TEAM_LOOKS.length }, (_, i) => i + 1).filter((n) => n > 1 && players % n === 0 && players / n > 1);
}

/** Losowe składy i kolory; ten sam `seed` daje ten sam podział. */
export function drawTeams(ids: PlayerId[], count: number, seed: string): Team[] {
  const looks = seededShuffle(TEAM_LOOKS, `kolory-${seed}`);
  const order = seededShuffle([...ids].sort(), seed);
  return Array.from({ length: count }, (_, t) => ({ ...looks[t], players: order.filter((_, i) => i % count === t) }));
}

/** Kolejność rzucania: po jednej osobie z każdej drużyny, potem następne osoby. */
export function throwOrder(teams: Team[]): PlayerId[] {
  return (teams[0]?.players ?? []).flatMap((_, i) => teams.map((t) => t.players[i]));
}

/** Czy drużyny są poprawne: równe, bez powtórzeń, w kolejności rzucania z `players`. */
export function areTeams(teams: Team[], players: Player[]): boolean {
  const order = throwOrder(teams);
  return (
    teamSplits(players.length).includes(teams.length) &&
    teams.every((t) => t.players.length === players.length / teams.length) &&
    order.length === players.length &&
    order.every((id, i) => id === players[i].id)
  );
}

/** Drużyny z sieci (nieufne dane): nazwa przycięta, kolor z listy, składy sprawdza `areTeams`. */
export function parseTeams(raw: unknown): Team[] {
  if (!Array.isArray(raw) || raw.length > TEAM_LOOKS.length) return [];
  return raw.map((t, i) => {
    const look = TEAM_LOOKS.find((l) => l.color === t?.color) ?? TEAM_LOOKS[i];
    const name = typeof t?.name === "string" ? t.name.trim().slice(0, MAX_TEAM_NAME) : "";
    return {
      name: name || look.name,
      color: look.color,
      players: Array.isArray(t?.players) ? t.players.filter((p: unknown) => typeof p === "string") : [],
    };
  });
}

export function teamOf(game: GameState, playerId: PlayerId): Team | null {
  return game.teams?.find((t) => t.players.includes(playerId)) ?? null;
}

/** Rewanż: składy losowane od nowa, nazwy i kolory zostają, a zaczyna następna drużyna. */
export function redrawTeams([first, ...rest]: Team[], seed: string): Team[] {
  const looks = [...rest, first];
  const drawn = drawTeams(looks.flatMap((t) => t.players), looks.length, seed);
  return looks.map((t, i) => ({ ...t, players: drawn[i].players }));
}
