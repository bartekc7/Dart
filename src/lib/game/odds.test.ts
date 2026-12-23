import { describe, expect, it } from "vitest";
import { applyTurn, createGame, createModeGame } from "./engine";
import { decimalOdds, formatOdds, oddsData, winChances } from "./odds";
import type { GameState, Turn } from "./types";

const P = ["a", "b", "c"].map((id) => ({ id, name: id }));
const turn = (playerId: string, scored: number, bust = false): Turn => ({ playerId, scored, bust });
/** Historia: `a` rzuca po 60, `b` po 20, a obie osoby kończą za pierwszym razem. */
const history = Array.from({ length: 20 }, () => ({ target: 201, turns: [turn("a", 60), turn("b", 20), turn("a", 60), turn("b", 20), turn("a", 60), turn("a", 21), turn("b", 20)] }));
const data = oddsData(history, ["a", "b", "c"]);
const game = (...scores: number[]): GameState => scores.reduce<GameState>((g, s) => applyTurn(g, s), { ...createGame(P, 201), id: "g" });

describe("kursy", () => {
  it("dzieli serie na te z dala od zera i na części brakujących punktów w końcówce", () => {
    const d = oddsData([{ target: 101, turns: [turn("a", 61), turn("b", 45), turn("a", 50, true), turn("a", 10), turn("a", 30)] }], ["a"]);
    expect(d.players.a.open).toEqual([61]);
    expect(d.league.open).toEqual([61, 45]);
    // Zostało 40: seria za duża, potem 10 z 40, a na końcu 30 z 30.
    expect(d.players.a.end).toEqual([[], [1.25, 0.25, 1], []]);
    expect(d.players.b).toBeUndefined();
  });

  it("lepszy gracz i mniejsza liczba punktów do zera dają większą szansę", () => {
    const start = winChances(game(), data)!;
    expect([...start.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(start.get("a")!).toBeGreaterThan(start.get("c")!);
    expect(start.get("c")!).toBeGreaterThan(start.get("b")!);
    expect(winChances(game(0, 180, 0), data)!.get("b")!).toBeGreaterThan(start.get("b")! + 0.2);
  });

  it("na każdym telefonie wychodzi to samo", () => {
    expect(winChances(game(60), data)).toEqual(winChances(game(60), data));
  });

  it("nie ma kursów bez historii ligi, po wygranej i w grach bez schodzenia do zera", () => {
    expect(winChances(game(), oddsData(history.slice(0, 2), ["a"]))).toBeNull();
    expect(winChances(game(180, 0, 0, 21), data)).toBeNull();
    expect(winChances(createModeGame(P, "killer"), data)).toBeNull();
  });

  it("zapis kursu", () => {
    expect([0.5, 0.25, 0.9999, 0.001].map((c) => formatOdds(decimalOdds(c)))).toEqual(["2,00", "4,00", "1,01", "100+"]);
  });
});
