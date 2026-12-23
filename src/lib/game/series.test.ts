import { describe, expect, it } from "vitest";
import { seriesByPlayer, seriesDarts, seriesLog } from "./series";
import type { GameState } from "./types";

const game: GameState = {
  players: [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ],
  settings: { target: 101 },
  turns: [
    { playerId: "a", scored: 26, bust: false, darts: [20, 5, 1], fields: ["20", "5", "1"] },
    { playerId: "b", scored: 80, bust: false },
    { playerId: "a", scored: 80, bust: true, darts: [20, 60], fields: ["20", "T20"] },
    { playerId: "b", scored: 21, bust: false, darts: [0, 21], fields: ["0", "T7"] },
    { playerId: "a", scored: 75, bust: false, darts: [25, 50, 0] },
  ],
} as GameState;

describe("seriesLog", () => {
  it("lists series newest first with what is left and per-player numbers", () => {
    const log = seriesLog(game);
    expect(log.map((e) => e.index)).toEqual([4, 3, 2, 1, 0]);
    expect(log.map((e) => [e.playerId, e.nr, e.left, e.place])).toEqual([
      ["a", 3, 0, 2],
      ["b", 2, 0, 1],
      ["a", 2, 75, null],
      ["b", 1, 21, null],
      ["a", 1, 75, null],
    ]);
  });
});

describe("seriesByPlayer", () => {
  it("grupuje serie graczy po kolei i zaznacza za duże", () => {
    expect(seriesByPlayer(game)).toEqual({
      a: [{ scored: 26 }, { scored: 80, bust: true }, { scored: 75 }],
      b: [{ scored: 80 }, { scored: 21 }],
    });
  });
});

describe("seriesDarts", () => {
  it("shows fields, misses as ✕, Bull, and points for old series", () => {
    expect(seriesDarts(game.turns[3])).toEqual(["✕", "T7"]);
    expect(seriesDarts({ playerId: "a", scored: 50, bust: false, darts: [50], fields: ["D25"] })).toEqual(["Bull"]);
    expect(seriesDarts(game.turns[4])).toEqual(["25", "50", "✕"]);
    expect(seriesDarts(game.turns[1])).toBeNull();
  });
});
