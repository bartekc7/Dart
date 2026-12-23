import { eliminationOf, isElimination } from "./elimination";
import { fieldLabel } from "./engine";
import { isSniper, sniperOf } from "./sniper";
import { teamOf } from "./teams";
import type { GameState, PlayerId, Turn } from "./types";

/** Jedna wpisana seria do pokazania w podglądzie gry. */
export interface SeriesEntry {
  /** Pozycja w state.turns – stały klucz serii. */
  index: number;
  turn: Turn;
  playerId: PlayerId;
  /** Która to seria tego gracza (1, 2, …). */
  nr: number;
  /** Ile graczowi (drużynie) zostało po tej serii. */
  left: number;
  /** Miejsce, gdy ta seria zakończyła grę gracza; inaczej null. */
  place: number | null;
  /** Gry spoza rankingu: „runda 2”, „pole 20” albo „dogrywka” zamiast „zostało X”. */
  part?: string;
}

/** Wszystkie serie gry od najnowszej, z tym, ile zostało po każdej. */
export function seriesLog(state: GameState): SeriesEntry[] {
  const scored = new Map<PlayerId, number>();
  const count = new Map<PlayerId, number>();
  let finished = 0;
  const out: SeriesEntry[] = [];
  const parts = isElimination(state)
    ? eliminationOf(state).turnRounds.map((t) => (t.playoff ? "dogrywka" : `runda ${t.round}`))
    : isSniper(state)
      ? sniperOf(state).turnRounds.map((t) => (t.playoff ? "dogrywka" : t.field === 25 ? "środek" : `pole ${t.field}`))
      : null;
  state.turns.forEach((turn, index) => {
    const id = turn.playerId;
    const nr = (count.get(id) ?? 0) + 1;
    count.set(id, nr);
    // W Wojnie drużyn liczy się wspólny wynik drużyny.
    const key = teamOf(state, id)?.players[0] ?? id;
    const total = (scored.get(key) ?? 0) + (turn.bust ? 0 : turn.scored);
    scored.set(key, total);
    const left = state.settings.target - total;
    const place = !parts && !turn.bust && left === 0 ? ++finished : null;
    const part = parts?.[index];
    out.push({ index, turn, playerId: id, nr, left, place, ...(part ? { part } : {}) });
  });
  return out.reverse();
}

/** Jedna seria w przebiegu zakończonej gry (historia). */
export interface GameSeries {
  scored: number;
  /** Za dużo – nie liczy się. */
  bust?: true;
  /** Rozstrzygała tylko remis (Killer, Przetrwanie, Snajper). */
  playoff?: true;
}

/** Przebieg gry: serie każdego gracza po kolei. */
export function seriesByPlayer(state: GameState): Record<PlayerId, GameSeries[]> {
  const parts = isElimination(state) ? eliminationOf(state).turnRounds : isSniper(state) ? sniperOf(state).turnRounds : null;
  const out: Record<PlayerId, GameSeries[]> = {};
  state.turns.forEach((t, i) => {
    (out[t.playerId] ??= []).push({ scored: t.scored, ...(t.bust ? { bust: true } : {}), ...(parts?.[i]?.playoff ? { playoff: true } : {}) });
  });
  return out;
}

/**
 * Rzutki serii jako osobne okienka: pola, gdy je znamy (T20, Bull, ✕ = pudło),
 * w starszych seriach same punkty. Null = wpisano tylko sumę serii.
 */
export function seriesDarts(turn: Turn): string[] | null {
  if (!turn.darts || turn.darts.length === 0) return null;
  if (turn.fields && turn.fields.length === turn.darts.length)
    return turn.fields.map((f) => (f === "0" ? "✕" : fieldLabel(f)));
  return turn.darts.map((d) => (d === 0 ? "✕" : String(d)));
}
