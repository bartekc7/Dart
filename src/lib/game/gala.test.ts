import { describe, expect, it } from "vitest";
import { endingSeason, galaAvailable, galaAwards, galaSeason, placeRows, seasonWrap } from "./gala";

const at = (iso: string) => new Date(iso);

describe("gala końca sezonu", () => {
  it("zaczyna się o 16:00 czasu polskiego ostatniego dnia kwartału (zima i lato)", () => {
    expect(galaSeason(at("2026-12-31T14:59:00Z"))).toBeNull();
    expect(endingSeason(at("2026-12-31T15:00:00Z"))).toBe("2026-4");
    expect(galaSeason(at("2027-09-30T13:59:00Z"))).toBeNull();
    expect(endingSeason(at("2027-09-30T14:00:00Z"))).toBe("2027-3");
    expect(endingSeason(at("2027-12-30T18:00:00Z"))).toBeNull();
  });

  it("zostaje dla spóźnionych do 14. dnia nowego sezonu, już bez powiadomienia", () => {
    expect(galaSeason(at("2027-01-14T12:00:00Z"))).toBe("2026-4");
    expect(endingSeason(at("2027-01-02T16:00:00Z"))).toBeNull();
    expect(galaSeason(at("2027-01-15T12:00:00Z"))).toBeNull();
    expect(galaSeason(at("2027-04-01T08:00:00Z"))).toBe("2027-1");
  });

  it("powtórka: minione sezony zawsze, bieżący dopiero od 16:00 ostatniego dnia", () => {
    expect(galaAvailable("2026-4", at("2026-12-31T14:59:00Z"))).toBe(false);
    expect(galaAvailable("2026-4", at("2026-12-31T15:00:00Z"))).toBe(true);
    expect(galaAvailable("2026-4", at("2027-02-20T12:00:00Z"))).toBe(true);
    expect(galaAvailable("2027-1", at("2027-02-20T12:00:00Z"))).toBe(false);
  });

  const row = (id: string, games: number, wins: number, avgPlace: number) => ({ id, name: id, games, wins, avgPlace });

  it("przy identycznym wyniku gracze dzielą miejsce", () => {
    expect(placeRows([row("a", 2, 1, 1.5), row("b", 2, 1, 1.5), row("c", 2, 0, 3)]).map((r) => r.place)).toEqual([1, 1, 3]);
  });

  it("liczy nagrody; ostatni dopiero od czterech graczy", () => {
    const turns = [
      { playerId: "a", scored: 100, bust: false },
      { playerId: "b", scored: 60, bust: true },
    ];
    const results = [
      { memberId: "a", place: 1 },
      { memberId: "b", place: 2 },
    ];
    const games = [
      { turns, results, durationMs: 600_000 },
      { turns: [{ playerId: "b", scored: 60, bust: false }], results },
    ];
    const rows = [row("a", 2, 2, 1), row("b", 2, 0, 2), row("c", 1, 0, 3)];
    const awards = galaAwards(games, rows);
    expect(awards.map((a) => [a.title, a.memberId])).toEqual([
      ["Rakieta sezonu", "a"],
      ["Korona „za dużo”", "b"],
      ["Stały element tarczy", "a"],
      ["Thriller sezonu", "a"],
    ]);
    expect(awards[0].text).toContain("100");
    expect(galaAwards(games, [...rows, row("d", 1, 0, 4)]).at(-1)).toMatchObject({ title: "Największy potencjał", memberId: "d" });
  });

  it("liczy sezon jednego gracza: seria, pole, zmora i kto był za nim", () => {
    const results = (order: string[]) => order.map((memberId, i) => ({ memberId, place: i + 1 }));
    const games = [
      { turns: [{ playerId: "a", scored: 60, bust: false, fields: ["T20", "0", "0"] }], results: results(["b", "a", "c"]) },
      { turns: [{ playerId: "a", scored: 90, bust: true }], results: results(["b", "a", "c"]) },
      { turns: [], results: results(["a", "b", "c"]) },
    ];
    expect(seasonWrap(games, "a")).toEqual({
      games: 3,
      wins: 1,
      bestSeries: 60,
      busts: 1,
      field: { name: "Triple 20", hits: 1 },
      nemesis: { memberId: "b", times: 2, shared: 3 },
      victim: { memberId: "c", times: 3, shared: 3 },
    });
    expect(seasonWrap(games, "x")).toBeNull();
  });
});
