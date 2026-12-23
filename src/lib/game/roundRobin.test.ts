import { describe, expect, it } from "vitest";
import { roundRobinMatches, roundRobinOf, roundRobinTable } from "./roundRobin";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
/** Zwycięzcy podani jako „wygrany-przegrany”. */
function winners(players: string[], ...games: string[]) {
  const won = new Map<number, string>();
  for (const g of games) {
    const pair = g.split("-");
    const m = roundRobinOf(players, new Map()).rounds.flatMap((r) => r.matches).find((x) => pair.includes(x.a.player!) && pair.includes(x.b.player!))!;
    won.set(m.no, pair[0]);
  }
  return won;
}
const table = (players: string[], games: string[], averages: Record<string, number> = {}) =>
  roundRobinTable(players, roundRobinOf(players, winners(players, ...games)), Object.entries(averages).map(([id, points]) => ({ id, points, series: 1 })));

describe("każdy z każdym", () => {
  it("każda para gra raz, a w kolejce nikt nie gra dwa razy", () => {
    for (let n = 3; n <= 10; n++) {
      const { rounds } = roundRobinOf(ids(n), new Map());
      const matches = rounds.flatMap((r) => r.matches);
      expect(matches).toHaveLength(roundRobinMatches(n));
      expect(matches.map((m) => m.no)).toEqual(matches.map((_, i) => i + 1));
      expect(new Set(matches.map((m) => [m.a.player, m.b.player].sort().join())).size).toBe(matches.length);
      for (const r of rounds) expect(new Set(r.matches.flatMap((m) => [m.a.player, m.b.player])).size).toBe(r.matches.length * 2);
    }
  });

  it("o miejscu decydują wygrane, potem bezpośredni mecz, na końcu średnia", () => {
    // p0 i p1 mają po 2 wygrane, p1 wygrał z p0, więc wyższa średnia p0 nie pomaga.
    const rows = table(ids(4), ["p0-p2", "p0-p3", "p1-p0", "p1-p2", "p3-p1", "p2-p3"], { p0: 90, p1: 20, p2: 40, p3: 30 });
    expect(rows.map((r) => [r.id, r.place, r.wins, r.losses])).toEqual([["p1", 1, 2, 1], ["p0", 2, 2, 1], ["p2", 3, 1, 2], ["p3", 4, 1, 2]]);
    // Trzy osoby wygrały po razie między sobą: rozstrzyga średnia.
    expect(table(ids(3), ["p0-p1", "p1-p2", "p2-p0"], { p0: 30, p1: 50, p2: 40 }).map((r) => r.id)).toEqual(["p1", "p2", "p0"]);
  });

  it("zupełny remis to wspólne miejsce, a bez rzutów nie ma średniej", () => {
    expect(table(ids(3), []).map((r) => [r.place, r.average])).toEqual([[1, null], [1, null], [1, null]]);
    expect(table(ids(3), ["p0-p1", "p0-p2"]).map((r) => [r.id, r.place])).toEqual([["p0", 1], ["p1", 2], ["p2", 2]]);
  });
});
