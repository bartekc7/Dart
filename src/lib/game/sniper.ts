import { SNIPER_SERIES } from "./modes";
import type { GameState, PlayerId } from "./types";

/*
 * Snajper: w każdej serii wszyscy celują w to samo wylosowane pole (1–20 albo środek).
 * - Trafienie = 1 punkt, double 2, triple 3 (środek: 25 = 1, Bull = 2).
 * - Po ustalonej liczbie serii wygrywa najwięcej punktów.
 * - Każdy remis rozstrzyga dogrywka: remisujący rzucają dodatkową serię w nowe pole.
 *   Zaczynamy od najniższego miejsca, więc o pierwsze gra się na końcu.
 * Pola losujemy z identyfikatora gry, więc telefon liczący, podgląd i serwer
 * mają te same bez przesyłania ich osobno, a cofnięcie serii ich nie zmienia.
 */

export type SniperGame = GameState & { mode: "sniper" };

export function isSniper(game: GameState): game is SniperGame {
  return game.mode === "sniper";
}

export function isSniperSeries(n: number): boolean {
  return SNIPER_SERIES.includes(n);
}

/** Pola gry w kolejności losowania: każde raz, dopiero potem od nowa. */
export function sniperFields(id: string): number[] {
  // FNV-1a + mulberry32: mały generator z ziarnem, taki sam w przeglądarce i na serwerze.
  let seed = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 0x01000193);
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const fields = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];
  for (let i = fields.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [fields[i], fields[j]] = [fields[j], fields[i]];
  }
  return fields;
}

/** Punkty rzutki („20”, „D20”, „T20”, „0” = pudło) przy danym polu; null, gdy to inne pole. */
export function sniperPoints(field: number, key: string): number | null {
  if (key === "0") return 0;
  if (key === String(field)) return 1;
  if (key === `D${field}`) return 2;
  return key === `T${field}` && field !== 25 ? 3 : null;
}

export interface Sniper {
  /** Która seria trwa (1, 2, …); dogrywki liczą się dalej. */
  round: number;
  /** Ile serii ma gra (bez dogrywek). */
  rounds: number;
  /** Pole, w które teraz celujemy (25 = środek). */
  field: number;
  /** Gracze dogrywki albo null. */
  playoff: PlayerId[] | null;
  /** O które miejsce jest dogrywka (null poza dogrywką). */
  playoffPlace: number | null;
  /** Kto teraz rzuca (null po końcu gry). */
  current: PlayerId | null;
  /** Punkty graczy bez dogrywek. */
  scores: Map<PlayerId, number>;
  /** Miejsca (puste, dopóki gra trwa). */
  places: Map<PlayerId, number>;
  /** Pole i dogrywka każdej serii, w kolejności `turns`. */
  turnRounds: { field: number; playoff: boolean }[];
}

export function sniperOf(game: SniperGame): Sniper {
  const ids = game.players.map((p) => p.id);
  const rounds = game.settings.target;
  const fields = sniperFields(game.id ?? "");
  const fieldOf = (round: number) => fields[(round - 1) % fields.length];
  const scores = new Map(ids.map((id) => [id, 0]));
  // Wyniki do porównania: suma gry, potem kolejne dogrywki.
  const results = new Map(ids.map((id) => [id, [0]]));
  const turnRounds: Sniper["turnRounds"] = [];
  let round = 1;
  let group = ids;
  let thrown = new Set<PlayerId>();
  let over = false;
  const tiedWith = (id: PlayerId) => ids.filter((o) => compare(results.get(o)!, results.get(id)!) === 0);
  const placeNow = (id: PlayerId) => 1 + ids.filter((o) => compare(results.get(o)!, results.get(id)!) > 0).length;

  for (const t of game.turns) {
    if (over) break;
    const playoff = round > rounds;
    turnRounds.push({ field: fieldOf(round), playoff });
    thrown.add(t.playerId);
    const r = results.get(t.playerId)!;
    if (playoff) r.push(t.scored);
    else {
      r[0] += t.scored;
      scores.set(t.playerId, r[0]);
    }
    if (thrown.size < group.length) continue;
    thrown = new Set();
    if (round >= rounds) {
      const last = Math.max(0, ...ids.filter((id) => tiedWith(id).length > 1).map(placeNow));
      group = ids.filter((id) => placeNow(id) === last);
      over = last === 0;
    }
    if (!over) round++;
  }

  const places = new Map<PlayerId, number>();
  if (over) for (const id of ids) places.set(id, placeNow(id));
  const playoff = !over && round > rounds ? group : null;
  return {
    round,
    rounds,
    field: fieldOf(round),
    playoff,
    playoffPlace: playoff && 1 + ids.filter((id) => !playoff.includes(id) && compare(results.get(id)!, results.get(playoff[0])!) > 0).length,
    current: over ? null : (group.find((id) => !thrown.has(id)) ?? null),
    scores,
    places,
    turnRounds,
  };
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** „seria 2 z 5” albo „dogrywka”. */
export function sniperPart(s: Sniper): string {
  return s.playoff ? "dogrywka" : `seria ${s.round} z ${s.rounds}`;
}

/** Nazwa pola do celowania: „20” albo „Środek”. */
export function sniperFieldName(field: number): string {
  return field === 25 ? "Środek" : String(field);
}

/** Dogrywka: kto i o które miejsce rzuca (null w zwykłej części gry). */
export function sniperNote(game: GameState, s: Sniper): string | null {
  if (!s.playoff) return null;
  const list = game.players.filter((p) => s.playoff!.includes(p.id)).map((p) => p.name);
  return `Dogrywka o ${s.playoffPlace}. miejsce: ${list.slice(0, -1).join(", ")} i ${list.at(-1)}`;
}
