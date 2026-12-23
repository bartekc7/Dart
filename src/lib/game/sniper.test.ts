import { describe, expect, it } from "vitest";
import { applyTurn, createModeGame, currentPlayer, isGameOver, rematch, standings, undoLastTurn } from "./engine";
import { gameTitle } from "./modes";
import { seriesDarts, seriesLog } from "./series";
import { sniperFields, sniperNote, sniperOf, sniperPart, sniperPoints, type SniperGame } from "./sniper";
import type { GameState } from "./types";

const P = ["Ola", "Kuba", "Marek"].map((name) => ({ id: name[0].toLowerCase(), name }));
const s = (g: GameState) => sniperOf(g as SniperGame);
const start = () => ({ ...createModeGame(P, "sniper", 5), id: "gra-1" });
/** Seria za `n` punktów (0–3): tyle pojedynczych trafień, reszta pudła. */
const hit = (g: GameState, n: number) => {
  const darts = [0, 1, 2].map((i) => (i < n ? 1 : 0));
  return applyTurn(g, n, darts, darts.map((d) => (d ? String(s(g).field) : "0")));
};
const play = (...points: number[]) => points.reduce(hit, start() as GameState);
const places = (g: GameState) => Object.fromEntries(standings(g).map((x) => [x.player.id, x.place]));
const four = Array(12).fill(1); // 4 pierwsze serie po 1 punkcie

describe("Snajper", () => {
  it("pola wynikają z identyfikatora gry i nie powtarzają się w 21 seriach", () => {
    expect(sniperFields("gra-1")).toEqual(sniperFields("gra-1"));
    expect(sniperFields("gra-1")).not.toEqual(sniperFields("gra-2"));
    expect([...sniperFields("gra-1")].sort((a, b) => a - b)).toEqual([...Array.from({ length: 20 }, (_, i) => i + 1), 25]);
  });

  it("wszyscy rzucają w to samo pole, nowa seria to nowe pole", () => {
    const g = play(1, 2);
    expect(s(g)).toMatchObject({ round: 1, field: sniperFields("gra-1")[0], current: "m" });
    const next = hit(g, 0);
    expect(s(next)).toMatchObject({ round: 2, field: sniperFields("gra-1")[1], current: "o" });
    expect(sniperPart(s(next))).toBe("seria 2 z 5");
    expect(s(undoLastTurn(next)).field).toBe(s(g).field);
  });

  it("punkty: trafienie 1, double 2, triple 3, środek bez triple", () => {
    expect(["0", "20", "D20", "T20", "19"].map((k) => sniperPoints(20, k))).toEqual([0, 1, 2, 3, null]);
    expect(["25", "D25", "T25"].map((k) => sniperPoints(25, k))).toEqual([1, 2, null]);
  });

  it("odrzuca inne pole, zawyżone punkty i serię bez trzech rzutek", () => {
    const g = start();
    const f = s(g).field;
    const other = f === 7 ? "8" : "7";
    expect(() => applyTurn(g, 1, [1, 0, 0], [other, "0", "0"])).toThrow();
    expect(() => applyTurn(g, 3, [3, 0, 0], [String(f), "0", "0"])).toThrow();
    expect(() => applyTurn(g, 9, [1, 0, 0], [String(f), "0", "0"])).toThrow();
    expect(() => applyTurn(g, 1, [1], [String(f)])).toThrow();
    expect(() => applyTurn(g, 3)).toThrow();
  });

  it("po ostatniej serii wygrywa najwięcej punktów", () => {
    const g = play(...four, 1, 3, 0);
    expect(isGameOver(g)).toBe(true);
    expect(places(g)).toEqual({ k: 1, o: 2, m: 3 });
    expect(s(g).scores.get("k")).toBe(7);
  });

  it("remis o dalsze miejsce też rozstrzyga dogrywka", () => {
    let g = play(...four, 1, 3, 1);
    expect(sniperNote(g, s(g))).toBe("Dogrywka o 2. miejsce: Ola i Marek");
    g = hit(g, 3); // wynik w połowie dogrywki nie zmienia tego, o co gramy
    expect(s(g)).toMatchObject({ playoffPlace: 2, current: "m" });
    expect(places(hit(g, 1))).toEqual({ k: 1, o: 2, m: 3 });
  });

  it("kilka remisów: najpierw niższe miejsce, o pierwsze na końcu; trójka może się podzielić", () => {
    const four4 = { ...createModeGame([...P, { id: "b", name: "Bartek" }], "sniper", 5), id: "gra-1" } as GameState;
    let g = [...Array(16).fill(1), 2, 0, 2, 0].reduce(hit, four4);
    expect(s(g)).toMatchObject({ playoff: ["k", "b"], playoffPlace: 3 });
    g = hit(hit(g, 0), 1);
    expect(s(g)).toMatchObject({ playoff: ["o", "m"], playoffPlace: 1 });
    expect(places(hit(hit(g, 0), 1))).toEqual({ m: 1, o: 2, b: 3, k: 4 });

    let t = play(...four, 1, 1, 1);
    expect(s(t).playoff).toEqual(["o", "k", "m"]);
    t = hit(hit(hit(t, 0), 2), 0);
    expect(s(t)).toMatchObject({ playoff: ["o", "m"], playoffPlace: 2 });
    expect(places(hit(hit(t, 1), 0))).toEqual({ k: 1, o: 2, m: 3 });
  });

  it("remis o pierwsze miejsce: dogrywka w nowe pole, aż ktoś wygra, bez zmiany punktów gry", () => {
    let g = play(...four, 2, 0, 2);
    expect(s(g)).toMatchObject({ playoff: ["o", "m"], current: "o", field: sniperFields("gra-1")[5] });
    expect(sniperNote(g, s(g))).toBe("Dogrywka o 1. miejsce: Ola i Marek");
    g = hit(hit(g, 1), 1);
    expect(s(g).playoff).toEqual(["o", "m"]);
    g = hit(hit(g, 0), 1);
    expect(currentPlayer(g)).toBeNull();
    expect(places(g)).toEqual({ m: 1, o: 2, k: 3 });
    expect([...s(g).scores.values()]).toEqual([6, 4, 6]);
    expect(seriesLog(g)[0]).toMatchObject({ part: "dogrywka", place: null });
  });

  it("lista serii pokazuje pole i rzutki, a rewanż zachowuje liczbę serii", () => {
    const g = play(2);
    const f = s(g).field;
    const [last] = seriesLog(g);
    expect(last.part).toBe(f === 25 ? "środek" : `pole ${f}`);
    expect(seriesDarts(last.turn)).toEqual([String(f), String(f), "✕"]);
    expect(rematch(g)).toMatchObject({ mode: "sniper", settings: { target: 5 }, turns: [] });
    expect(gameTitle("sniper", 5)).toBe("Snajper, 5 serii");
    expect(() => createModeGame(P, "sniper", 6)).toThrow();
  });
});
