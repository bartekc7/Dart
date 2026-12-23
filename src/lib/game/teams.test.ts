import { describe, expect, it } from "vitest";
import { applyTurn, canEndEarly, createTeamGame, currentPlayer, endGame, finishedAt, isGameOver, placeOf, rematch, remainingFor, standings, undoLastTurn, winnerName } from "./engine";
import { seriesLog } from "./series";
import { areTeams, drawTeams, parseTeams, redrawTeams, teamSplits, throwOrder } from "./teams";
import type { GameState, Team } from "./types";

const P = ["a1", "a2", "b1", "b2", "c1", "c2"].map((id) => ({ id, name: id.toUpperCase() }));
const T: Team[] = [
  { name: "Orły", color: "#2563eb", players: ["a1", "a2"] },
  { name: "Czerwoni", color: "#dc2626", players: ["b1", "b2"] },
  { name: "Zieloni", color: "#16a34a", players: ["c1", "c2"] },
];
const game = (teams: number) => createTeamGame(P.slice(0, teams * 2), T.slice(0, teams), 201);
const play = (g: GameState, ...scores: number[]) => scores.reduce((s, n) => applyTurn(s, n), g);
const places = (g: GameState) => Object.fromEntries(standings(g).map((s) => [s.player.id, s.place]));

describe("Wojna drużyn", () => {
  it("podział: tylko parzyście, od 4 osób", () => {
    expect([3, 4, 5, 6, 8, 12].map(teamSplits)).toEqual([[], [2], [], [2, 3], [2, 4], [2, 3, 4, 6]]);
  });

  it("losowanie: równe składy, każdy raz, różne kolory, to samo ziarno = ten sam wynik", () => {
    const ids = P.map((p) => p.id);
    const teams = drawTeams(ids, 3, "x");
    expect(teams.map((t) => t.players.length)).toEqual([2, 2, 2]);
    expect(teams.flatMap((t) => t.players).sort()).toEqual(ids);
    expect(new Set(teams.map((t) => t.color)).size).toBe(3);
    expect(drawTeams([...ids].reverse(), 3, "x")).toEqual(teams);
    expect(drawTeams(ids, 3, "y")).not.toEqual(teams);
  });

  it("drużyny rzucają na zmianę, a w drużynie kolejne osoby", () => {
    let g = game(2);
    const order = [];
    for (let i = 0; i < 5; i++) {
      order.push(currentPlayer(g)!.id);
      g = applyTurn(g, 1);
    }
    expect(order).toEqual(["a1", "b1", "a2", "b2", "a1"]);
    expect(remainingFor(g, "a2")).toBe(198);
    expect(seriesLog(g)[0]).toMatchObject({ playerId: "a1", nr: 2, left: 198 });
  });

  it("za duża seria liczy się względem wyniku drużyny", () => {
    const g = play(game(2), 180, 0, 22);
    expect(g.turns[2].bust).toBe(true);
    expect(remainingFor(g, "a1")).toBe(21);
  });

  it("dwie drużyny: równe zero kończy grę, cała drużyna ma to samo miejsce", () => {
    const g = play(game(2), 180, 10, 21);
    expect(isGameOver(g)).toBe(true);
    expect(places(g)).toEqual({ a1: 1, a2: 1, b1: 2, b2: 2 });
    expect(winnerName(g)).toBe("Orły");
    expect(finishedAt(g, "a1")).toBe(g.turns[2].at);
    expect(isGameOver(undoLastTurn(g))).toBe(false);
  });

  it("trzy drużyny: po zwycięstwie pozostałe grają o drugie miejsce, można też skończyć od razu", () => {
    let g = play(game(3), 180, 100, 50, 21);
    expect(isGameOver(g)).toBe(false);
    expect([placeOf(g, "a1"), placeOf(g, "a2"), placeOf(g, "b1")]).toEqual([1, 1, null]);
    expect(currentPlayer(g)?.id).toBe("b2");
    expect(canEndEarly(g)).toBe(true);
    expect(places(endGame(g))).toEqual({ a1: 1, a2: 1, b1: 2, b2: 2, c1: 3, c2: 3 });
    g = play(g, 1, 151);
    expect(places(g)).toEqual({ a1: 1, a2: 1, c1: 2, c2: 2, b1: 3, b2: 3 });
    expect(seriesLog(g)[0].place).toBe(2);
    // Remis przy wcześniejszym końcu nie rozdziela składów.
    expect(places(endGame(play(game(3), 180, 50, 50, 21)))).toEqual({ a1: 1, a2: 1, b1: 2, b2: 2, c1: 3, c2: 3 });
  });

  it("rewanż: składy losowane od nowa, nazwy zostają, zaczyna następna drużyna", () => {
    const r = rematch(game(3));
    expect(r.teams!.map((t) => t.name)).toEqual(["Czerwoni", "Zieloni", "Orły"]);
    expect(r.players.map((p) => p.id).sort()).toEqual(P.map((p) => p.id));
    expect(areTeams(r.teams!, r.players)).toBe(true);
    const splits = Array.from({ length: 20 }, (_, i) => redrawTeams(T, `s${i}`).map((t) => [...t.players].sort().join()).sort().join("|"));
    expect(new Set(splits).size).toBeGreaterThan(1);
  });

  it("odrzuca nierówne drużyny i czyści dane z sieci", () => {
    expect(() => createTeamGame(P.slice(0, 4), [T[0], { ...T[1], players: ["b1"] }], 201)).toThrow();
    expect(() => createTeamGame(P.slice(0, 4), T.slice(0, 2), 101)).toThrow();
    expect(areTeams([T[0], T[0]], P.slice(0, 4))).toBe(false);
    expect(parseTeams([{ name: "  ", color: "red", players: ["a1", 5] }, null])).toEqual([
      { name: "Niebiescy", color: "#2563eb", players: ["a1"] },
      { name: "Czerwoni", color: "#dc2626", players: [] },
    ]);
    expect(throwOrder([])).toEqual([]);
  });
});
