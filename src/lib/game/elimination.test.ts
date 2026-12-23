import { describe, expect, it } from "vitest";
import { eliminationOf, roundNote } from "./elimination";
import { applyTurn, createModeGame, currentPlayer, isGameOver, rematch, standings, undoLastTurn } from "./engine";
import type { EliminationMode } from "./modes";
import { seriesLog } from "./series";
import type { GameState } from "./types";

const P = [
  { id: "o", name: "Ola" },
  { id: "k", name: "Kuba" },
  { id: "m", name: "Marek" },
  { id: "b", name: "Bartek" },
];
const play = (mode: EliminationMode, scores: number[], n = 4) =>
  scores.reduce((g, s) => applyTurn(g, s), createModeGame(P.slice(0, n), mode));
const elim = (g: GameState) => eliminationOf(g as GameState & { mode: EliminationMode });
const places = (g: GameState) => Object.fromEntries(standings(g).map((s) => [s.player.id, s.place]));

describe("Przetrwanie", () => {
  it("co rundę odpada najsłabszy, 4 osoby = 3 rundy", () => {
    const g = play("survival", [10, 20, 30, 40, /* 2 */ 50, 20, 60, /* 3 */ 41, 40]);
    expect(isGameOver(g)).toBe(true);
    expect(places(g)).toEqual({ k: 1, b: 2, m: 3, o: 4 });
  });

  it("remis na dole: rzucają dalej tylko remisujący, aż ktoś przegra", () => {
    let g = play("survival", [20, 60, 20, 45]);
    expect(elim(g).playoff).toEqual(["o", "m"]);
    expect(roundNote(g, elim(g))).toBe("Remis! Dogrywka: Ola i Marek");
    expect(currentPlayer(g)?.id).toBe("o");
    g = applyTurn(applyTurn(g, 30), 30); // znów remis
    expect(elim(g).playoff).toEqual(["o", "m"]);
    g = applyTurn(applyTurn(g, 31), 5);
    expect(elim(g)).toMatchObject({ round: 2, playoff: null, last: { round: 1, losers: ["m"], out: ["m"] } });
    expect(seriesLog(g).map((s) => s.part)).toEqual([...Array(4).fill("dogrywka"), ...Array(4).fill("runda 1")]);
  });

  it("cofnięcie ostatniej serii wskrzesza gracza", () => {
    const g = undoLastTurn(play("survival", [10, 20, 30, 40]));
    expect(currentPlayer(g)?.id).toBe("b");
    expect(elim(g).places.size).toBe(0);
  });
});

describe("Killer", () => {
  it("słabsza połowa traci życie; pierwszy odpada najwcześniej po 3. rundzie", () => {
    let g = play("killer", [10, 20, 30, 40]);
    expect([...elim(g).lives.values()]).toEqual([2, 2, 3, 3]);
    g = [10, 20, 30, 40, 10, 20, 30, 40].reduce((s, n) => applyTurn(s, n), g);
    // Oboje odpadli w tej samej rundzie: lepszy wynik = wyższe miejsce.
    expect(elim(g).places).toEqual(new Map([["o", 4], ["k", 3]]));
    expect(elim(g).round).toBe(4);
  });

  it("nieparzyście zaokrągla w dół: z 3 osób życie traci jedna", () => {
    expect([...elim(play("killer", [10, 20, 30], 3)).lives.values()]).toEqual([2, 3, 3]);
  });

  it("dogrywka tylko o brakujące miejsce: najsłabszy już przegrał", () => {
    let g = play("killer", [5, 20, 20, 40]);
    expect(elim(g).playoff).toEqual(["k", "m"]);
    g = applyTurn(applyTurn(g, 60), 1);
    expect(elim(g).last?.losers).toEqual(["o", "m"]);
  });

  it("dogrywka trzech, gdy przegrać ma dwóch", () => {
    let g = play("killer", [20, 20, 20, 40]);
    expect(elim(g).playoff).toHaveLength(3);
    g = [1, 2, 3].reduce((s, n) => applyTurn(s, n), g);
    expect(elim(g).last?.losers).toEqual(["o", "k"]);
  });

  it("równy wynik przy odpadnięciu = to samo miejsce", () => {
    const g = play("killer", [7, 7, 30, 40, 7, 7, 30, 40, 7, 7, 30, 40]);
    expect(elim(g).places).toEqual(new Map([["o", 3], ["k", 3]]));
  });

  it("bezpieczny próg dopiero, gdy wiadomo, kto przegra", () => {
    expect(elim(play("killer", [10])).safeFrom).toBeNull();
    expect(elim(play("killer", [10, 26])).safeFrom).toBe(27);
    expect(elim(play("killer", [10, 26, 5])).safeFrom).toBe(11);
  });
});

it("rewanż zachowuje rodzaj gry, a seria nie może być „za dużo”", () => {
  const g = play("killer", [180]);
  expect(g.turns[0].bust).toBe(false);
  expect(rematch(g)).toMatchObject({ mode: "killer", turns: [], players: [{ id: "k" }, { id: "m" }, { id: "b" }, { id: "o" }] });
  expect(() => createModeGame(P.slice(0, 2), "survival")).toThrow();
});
