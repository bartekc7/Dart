import { describe, expect, it } from "vitest";
import { bracketOf, bracketPlaces, isReady, matchOf, nextMatch, type Bracket } from "./bracket";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
/** Rozgrywa cały turniej; `pick` wybiera zwycięzcę meczu. */
function playAll(n: number, pick: (a: string, b: string) => string): Bracket {
  const won = new Map<number, string>();
  for (;;) {
    const b = bracketOf(ids(n), won);
    const m = b.rounds.flatMap((r) => r.matches).find(isReady);
    if (!m) return b;
    won.set(m.no, pick(m.a.player!, m.b.player!));
  }
}

describe("drabinka", () => {
  it("5 osób: dwa mecze i Dzika Karta, potem mecz i Dzika Karta dla kogoś innego, potem finał", () => {
    const b = bracketOf(ids(5), new Map([[1, "p1"]]));
    expect(b.rounds.map((r) => [r.name, r.matches.length, !!r.bye])).toEqual([["Ćwierćfinały", 2, true], ["Półfinał", 1, true], ["Finał", 1, false]]);
    expect(b.rounds[0].bye).toEqual({ player: "p4" });
    expect(matchOf(b, 3)).toEqual({ no: 3, a: { player: "p4" }, b: { player: "p1", from: 1 }, winner: null });
    expect(b.rounds[1].bye).toEqual({ player: null, from: 2 });
    // Zwycięzca meczu 2 przez Dziką Kartę trafia od razu do finału.
    expect([nextMatch(b, 1)?.no, nextMatch(b, 2)?.no, nextMatch(b, 4)]).toEqual([3, 4, null]);
  });

  it("dla każdej liczby graczy: meczów o jeden mniej, nikt nie ma dwóch Dzikich Kart, wszyscy mają miejsce", () => {
    for (let n = 3; n <= 32; n++)
      for (const pick of [(a: string) => a, (_: string, b: string) => b]) {
        const b = playAll(n, pick);
        expect(b.rounds.flatMap((r) => r.matches)).toHaveLength(n - 1);
        const byes = b.rounds.flatMap((r) => r.bye?.player ?? []);
        expect(new Set(byes).size).toBe(byes.length);
        expect(bracketPlaces(b).size).toBe(n);
      }
  });

  it("miejsca: przegrani półfinałów dzielą trzecie, a przed końcem miejsc nie ma", () => {
    expect(Object.fromEntries(bracketPlaces(playAll(4, (a) => a)))).toEqual({ p0: 1, p2: 2, p1: 3, p3: 3 });
    expect(Object.fromEntries(bracketPlaces(playAll(3, (a) => a)))).toEqual({ p2: 1, p0: 2, p1: 3 });
    expect(bracketPlaces(bracketOf(ids(4), new Map())).size).toBe(0);
  });

  it("wynik osoby spoza meczu się nie liczy", () => {
    expect(matchOf(bracketOf(ids(4), new Map([[1, "p3"]])), 1)?.winner).toBeNull();
  });
});
