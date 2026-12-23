import { eliminationOf, isElimination } from "./elimination";
import { fieldLabel } from "./engine";
import type { GameState, PlayerId, Turn } from "./types";

/** Jedna wpisana seria do pokazania w podglądzie gry. */
export interface SeriesEntry {
  /** Pozycja w state.turns – stały klucz serii. */
  index: number;
  turn: Turn;
  playerId: PlayerId;
  /** Która to seria tego gracza (1, 2, …). */
  nr: number;
  /** Ile graczowi zostało po tej serii. */
  left: number;
  /** Miejsce, gdy ta seria zakończyła grę gracza; inaczej null. */
  place: number | null;
  /** Gra na eliminację: „runda 2” albo „dogrywka” zamiast „zostało X”. */
  part?: string;
}

/** Wszystkie serie gry od najnowszej, z tym, ile zostało po każdej. */
export function seriesLog(state: GameState): SeriesEntry[] {
  const scored = new Map<PlayerId, number>();
  const count = new Map<PlayerId, number>();
  let finished = 0;
  const out: SeriesEntry[] = [];
  const parts = isElimination(state) ? eliminationOf(state).turnRounds : null;
  state.turns.forEach((turn, index) => {
    const id = turn.playerId;
    const nr = (count.get(id) ?? 0) + 1;
    count.set(id, nr);
    const total = (scored.get(id) ?? 0) + (turn.bust ? 0 : turn.scored);
    scored.set(id, total);
    const left = state.settings.target - total;
    const place = !parts && !turn.bust && left === 0 ? ++finished : null;
    const part = parts?.[index];
    out.push({ index, turn, playerId: id, nr, left, place, ...(part ? { part: part.playoff ? "dogrywka" : `runda ${part.round}` } : {}) });
  });
  return out.reverse();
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
