import { ELIMINATION, type EliminationMode } from "./modes";
import type { GameState, PlayerId } from "./types";

/*
 * Gry na eliminację: Killer i Przetrwanie.
 * - W rundzie każdy, kto jeszcze gra, rzuca jedną serię.
 * - Najsłabsi w rundzie tracą życie (ilu – zob. ELIMINATION); bez życia gracz odpada.
 * - Remis na granicy rozstrzyga dogrywka: remisujący rzucają jeszcze jedną serię.
 * Wszystko wyliczamy z listy serii, więc cofnięcie zawsze jest spójne.
 */

/** Kto przegrał ostatnią zakończoną rundę. */
export interface RoundResult {
  round: number;
  losers: PlayerId[];
  /** Ci z przegranych, którzy stracili ostatnie życie. */
  out: PlayerId[];
}

export interface Elimination {
  mode: EliminationMode;
  round: number;
  /** Gracze dogrywki albo null, gdy trwa zwykła część rundy. */
  playoff: PlayerId[] | null;
  /** Kto teraz rzuca (null po końcu gry). */
  current: PlayerId | null;
  lives: Map<PlayerId, number>;
  /** Punkty w bieżącej rundzie; w dogrywce punkty dogrywki zastępują te z rundy. */
  scores: Map<PlayerId, number>;
  /**
   * Od ilu punktów rzucający na pewno nie przegra tej części rundy;
   * null, gdy jeszcze nie wiadomo (za mało osób rzuciło).
   */
  safeFrom: number | null;
  last: RoundResult | null;
  /** Miejsca tych, którzy odpadli (po końcu gry także zwycięzcy). */
  places: Map<PlayerId, number>;
  /** W której rundzie gracz odpadł. */
  outRound: Map<PlayerId, number>;
  /** Runda i dogrywka każdej serii, w kolejności `turns`. */
  turnRounds: { round: number; playoff: boolean }[];
}

/** Porównanie wyników rundy: najpierw seria, potem kolejne dogrywki. */
function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function eliminationOf(game: GameState & { mode: EliminationMode }): Elimination {
  const info = ELIMINATION[game.mode];
  const ids = game.players.map((p) => p.id);
  const lives = new Map(ids.map((id) => [id, info.lives]));
  const places = new Map<PlayerId, number>();
  const outRound = new Map<PlayerId, number>();
  const turnRounds: Elimination["turnRounds"] = [];
  let last: RoundResult | null = null;
  let round = 1;
  let alive = ids;

  // Bieżąca część rundy: kto w niej rzuca i ilu z nich ma przegrać.
  let group = alive;
  let toLose = info.losers(alive.length);
  let playoff = false;
  let thrown = new Map<PlayerId, number>();
  // Przegrani wskazani już przed dogrywką oraz wszystkie wyniki rundy.
  let losers: PlayerId[] = [];
  let results = new Map<PlayerId, number[]>();

  function startRound() {
    group = alive;
    toLose = info.losers(alive.length);
    playoff = false;
    thrown = new Map();
    losers = [];
    results = new Map();
  }

  function endRound() {
    for (const id of losers) lives.set(id, lives.get(id)! - 1);
    const out = losers.filter((id) => lives.get(id) === 0);
    alive = alive.filter((id) => lives.get(id)! > 0);
    // Kto w tej samej rundzie rzucił lepiej, ma wyższe miejsce; równy wynik = to samo miejsce.
    for (const id of out) {
      const better = out.filter((o) => compare(results.get(o)!, results.get(id)!) > 0).length;
      places.set(id, alive.length + 1 + better);
      outRound.set(id, round);
    }
    last = { round, losers: ids.filter((id) => losers.includes(id)), out: ids.filter((id) => out.includes(id)) };
    if (alive.length === 1) places.set(alive[0], 1);
    else {
      round++;
      startRound();
    }
  }

  for (const t of game.turns) {
    if (alive.length <= 1) break;
    turnRounds.push({ round, playoff });
    thrown.set(t.playerId, t.scored);
    results.set(t.playerId, [...(results.get(t.playerId) ?? []), t.scored]);
    if (thrown.size < group.length) continue;

    const limit = [...thrown.values()].sort((a, b) => a - b)[toLose - 1];
    const below = group.filter((id) => thrown.get(id)! < limit);
    const tied = group.filter((id) => thrown.get(id) === limit);
    losers = [...losers, ...below];
    if (below.length + tied.length === toLose) {
      losers = [...losers, ...tied];
      endRound();
    } else {
      toLose -= below.length;
      group = tied;
      playoff = true;
      thrown = new Map();
    }
  }

  const over = alive.length <= 1;
  const soFar = [...thrown.values()].sort((a, b) => a - b);
  const scores = new Map([...results].map(([id, r]) => [id, r.at(-1)!]));
  if (playoff) for (const id of group) if (!thrown.has(id)) scores.delete(id);
  return {
    mode: game.mode,
    round,
    playoff: playoff && !over ? group : null,
    current: over ? null : (group.find((id) => !thrown.has(id)) ?? null),
    lives,
    scores,
    safeFrom: !over && soFar.length >= toLose ? soFar[toLose - 1] + 1 : null,
    last,
    places,
    outRound,
    turnRounds,
  };
}

/** Gra na eliminację? (zawęża typ stanu gry) */
export function isElimination(game: GameState): game is GameState & { mode: EliminationMode } {
  return game.mode === "killer" || game.mode === "survival";
}

/** „Ola i Kuba” / „Ola, Kuba i Marek”. */
function names(game: GameState, ids: PlayerId[]): string {
  const list = ids.map((id) => game.players.find((p) => p.id === id)?.name ?? "");
  return list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} i ${list.at(-1)}`;
}

/** „życie tracą Ola i Kuba, odpada Marek” – wynik zakończonej rundy. */
export function roundResultText(game: GameState, r: RoundResult): string {
  const hit = r.losers.filter((id) => !r.out.includes(id));
  return [
    hit.length ? `${hit.length > 1 ? "życie tracą" : "życie traci"} ${names(game, hit)}` : "",
    r.out.length ? `${r.out.length > 1 ? "odpadają" : "odpada"} ${names(game, r.out)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** Linijka nad wynikami: trwająca dogrywka albo wynik poprzedniej rundy (null na początku gry). */
export function roundNote(game: GameState, e: Elimination): string | null {
  if (e.playoff) return `Remis! Dogrywka: ${names(game, e.playoff)}`;
  return e.last ? `Runda ${e.last.round}: ${roundResultText(game, e.last)}` : null;
}
