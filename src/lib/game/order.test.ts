import { describe, expect, it } from "vitest";
import { orderPlayers, toOrderMode } from "./order";
import type { RankingRow } from "./history";

const row = (id: string): RankingRow => ({ id, name: id, games: 1, wins: 0, avgPlace: 1 });
// Ranking: Ola 1., Bartek 2., Marek 3.
const rows = [row("ola"), row("bartek"), row("marek")];

describe("orderPlayers", () => {
  it("ręcznie: zostawia kolejność wyboru", () => {
    expect(orderPlayers(["marek", "ola", "bartek"], rows, "manual")).toEqual(["marek", "ola", "bartek"]);
  });

  it("jak w F1: najlepszy pierwszy, gracze spoza rankingu na końcu w kolejności wyboru", () => {
    expect(orderPlayers(["nowy2", "marek", "nowy1", "ola"], rows, "ranking")).toEqual(["ola", "marek", "nowy2", "nowy1"]);
  });

  it("od najsłabszego: gracze spoza rankingu na początku, najlepszy na końcu", () => {
    expect(orderPlayers(["ola", "nowy2", "bartek", "nowy1", "marek"], rows, "reverse")).toEqual([
      "nowy2",
      "nowy1",
      "marek",
      "bartek",
      "ola",
    ]);
  });

  it("pusty ranking: kolejność wyboru", () => {
    expect(orderPlayers(["b", "a"], [], "ranking")).toEqual(["b", "a"]);
    expect(orderPlayers(["b", "a"], [], "reverse")).toEqual(["b", "a"]);
  });

  it("domyślnie od najsłabszych", () => {
    expect(toOrderMode("ranking")).toBe("ranking");
    expect(toOrderMode("manual")).toBe("manual");
    expect(toOrderMode(null)).toBe("reverse");
    expect(toOrderMode("xyz")).toBe("reverse");
  });
});
