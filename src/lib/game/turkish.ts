import { seededShuffle } from "./shuffle";
import type { GameState, PlayerId, Turn } from "./types";

/*
 * Turkish Tournament: każdy ma 10 żyć i własny numer 1–20.
 * - Trafienie w numer innego gracza zabiera mu 1, 2 albo 3 życia, we własny – rzucającemu.
 * - Rzucający może się leczyć (25 = +1, Bull = +2), najwyżej do 10.
 * - Kto straci ostatnie życie, odpada na stałe. Wygrywa ostatni gracz z życiem.
 * Telefon liczący wpisuje zmiany żyć, a nie rzutki, więc kolejkę przekazuje przyciskiem.
 * Numery losujemy z identyfikatora gry, a resztę wyliczamy z listy serii,
 * więc nic więcej nie trzeba zapisywać, a cofnięcie zawsze jest spójne.
 */

export const TURKISH_LIVES = 10;
/** Tyle jest numerów na tarczy. */
export const TURKISH_MAX_PLAYERS = 20;

export type TurkishGame = GameState & { mode: "turkish" };

export function isTurkish(game: GameState): game is TurkishGame {
  return game.mode === "turkish";
}

export interface Turkish {
  /** Numer gracza na tarczy (1–20). */
  numbers: Map<PlayerId, number>;
  lives: Map<PlayerId, number>;
  /** Kto teraz rzuca (null po końcu gry). */
  current: PlayerId | null;
  /** Trwająca seria rzucającego albo null, gdy jeszcze nic w niej nie wpisano. */
  turn: Turn | null;
  /** Miejsca tych, którzy odpadli (po końcu gry także zwycięzcy). */
  places: Map<PlayerId, number>;
  /** Ile żyć gracz zabrał innym. */
  taken: Map<PlayerId, number>;
}

export function turkishOf(game: TurkishGame): Turkish {
  const ids = game.players.map((p) => p.id);
  const drawn = seededShuffle(Array.from({ length: TURKISH_MAX_PLAYERS }, (_, i) => i + 1), `turkish:${game.id ?? ""}`);
  const lives = new Map(ids.map((id) => [id, TURKISH_LIVES]));
  const taken = new Map(ids.map((id) => [id, 0]));
  const places = new Map<PlayerId, number>();
  let alive = ids.length;

  for (const t of game.turns) {
    for (const { to, by } of t.hits ?? []) {
      const before = lives.get(to) ?? 0;
      if (before === 0 || alive <= 1) continue;
      const after = Math.min(TURKISH_LIVES, Math.max(0, before + by));
      lives.set(to, after);
      if (to !== t.playerId && after < before) taken.set(t.playerId, taken.get(t.playerId)! + before - after);
      if (after === 0) places.set(to, alive--);
    }
  }

  const over = alive <= 1;
  if (over) for (const id of ids) if (lives.get(id)! > 0) places.set(id, 1);

  // Rzuca dalej ten sam, dopóki nie przekaże kolejki albo sam nie odpadnie.
  const last = game.turns.at(-1);
  let current: PlayerId | null = null;
  let turn: Turn | null = null;
  if (!over) {
    if (last && !last.done && lives.get(last.playerId)! > 0) {
      current = last.playerId;
      turn = last;
    } else {
      const start = last ? ids.indexOf(last.playerId) + 1 : 0;
      for (let k = 0; k < ids.length && !current; k++) {
        const id = ids[(start + k) % ids.length];
        if (lives.get(id)! > 0) current = id;
      }
    }
  }
  return { numbers: new Map(ids.map((id, i) => [id, drawn[i]])), lives, current, turn, places, taken };
}

/** Czy można teraz wpisać taką zmianę: −1/−2/−3 komukolwiek w grze, +1/+2 tylko rzucającemu bez kompletu żyć. */
export function canHit(t: Turkish, to: PlayerId, by: number): boolean {
  const left = t.lives.get(to) ?? 0;
  if (t.current === null || left === 0) return false;
  if (by === -1 || by === -2 || by === -3) return true;
  return (by === 1 || by === 2) && to === t.current && left < TURKISH_LIVES;
}

/** Czas zapisu (ms) i początek gry; null = bez czasu (gra odtwarzana przez serwer). */
function stamp(state: TurkishGame, turns: Turn[], at: number | null, startedAt?: number): TurkishGame {
  if (at === null) return { ...state, turns };
  turns[turns.length - 1] = { ...turns[turns.length - 1], at };
  return { ...state, turns, startedAt: state.startedAt ?? startedAt ?? at };
}

/** Zapisuje jedną zmianę żyć w serii rzucającego. */
export function turkishHit(state: TurkishGame, to: PlayerId, by: number, at: number | null = Date.now(), startedAt?: number): TurkishGame {
  const t = turkishOf(state);
  if (!canHit(t, to, by)) throw new Error("Nie można tak zmienić życia.");
  const turn: Turn = t.turn ?? { playerId: t.current!, scored: 0, bust: false, hits: [] };
  const turns = [...(t.turn ? state.turns.slice(0, -1) : state.turns), { ...turn, hits: [...(turn.hits ?? []), { to, by }] }];
  return stamp(state, turns, at, startedAt);
}

/** „Następny gracz”: kończy serię rzucającego (także pustą, gdy same pudła). */
export function turkishNext(state: TurkishGame, at: number | null = Date.now(), startedAt?: number): TurkishGame {
  const t = turkishOf(state);
  if (t.current === null) throw new Error("Gra jest już zakończona.");
  const turn: Turn = t.turn ?? { playerId: t.current, scored: 0, bust: false, hits: [] };
  const turns = [...(t.turn ? state.turns.slice(0, -1) : state.turns), { ...turn, done: true as const }];
  return stamp(state, turns, at, startedAt);
}

/** Cofa ostatnie dotknięcie: przekazanie kolejki albo ostatnią zmianę żyć. */
export function turkishUndo(state: TurkishGame): TurkishGame {
  const last = state.turns.at(-1);
  if (!last) return state;
  const rest = state.turns.slice(0, -1);
  const { done, ...open } = last;
  const hits = done ? (open.hits ?? []) : (open.hits ?? []).slice(0, -1);
  const turns = hits.length ? [...rest, { ...open, hits }] : rest;
  if (turns.length) return { ...state, turns };
  const { startedAt: _, ...fresh } = state;
  return { ...fresh, turns };
}
