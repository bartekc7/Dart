import { describe, expect, it } from "vitest";
import type { GameRecord } from "./history";
import { computeSeasons, seasonDaysLeft, seasonKey, seasonLabel, seasonMonths, seasonRanking, seasonTitle } from "./seasons";

const game = (id: string, finishedAt: string, ...names: string[]): GameRecord => ({
  id,
  finishedAt,
  target: 101,
  results: names.map((name, i) => ({ id: name, name, place: i + 1 })),
});

describe("sezony", () => {
  it("kwartał w czasie polskim", () => {
    expect(seasonKey("2026-12-31T22:59:00Z")).toBe("2026-4"); // 23:59 w Polsce
    expect(seasonKey("2026-12-31T23:00:00Z")).toBe("2027-1"); // północ w Polsce
    expect(seasonKey("2026-06-30T21:59:00Z")).toBe("2026-2");
    expect(seasonKey("2026-06-30T22:00:00Z")).toBe("2026-3");
    expect(seasonTitle("2026-4")).toBe("Sezon IV 2026");
    expect(seasonMonths("2027-1")).toBe("styczeń–marzec");
  });

  it("dni do końca sezonu", () => {
    expect(seasonDaysLeft(new Date("2026-12-21T12:00:00Z"))).toBe(11);
    expect(seasonDaysLeft(new Date("2026-10-01T12:00:00Z"))).toBe(92);
    expect(seasonDaysLeft(new Date("2027-01-01T12:00:00Z"))).toBe(90);
  });

  it("ranking liczy wszystkie gry bieżącego sezonu, nie tylko 10 ostatnich", () => {
    const now = new Date("2026-12-21T12:00:00Z");
    const history = [
      ...Array.from({ length: 12 }, (_, i) => game(`g${i}`, `2026-12-${String(20 - i).padStart(2, "0")}T18:00:00Z`, "Ala", "Ola")),
      game("stara", "2026-09-30T12:00:00Z", "Ola", "Ala"),
      game("solo", "2026-12-20T19:00:00Z", "Ala"),
    ];
    const r = seasonRanking(history, now);
    expect(r.games).toBe(12);
    expect(r.rows.map((x) => [x.name, x.games, x.wins])).toEqual([
      ["Ala", 12, 12],
      ["Ola", 12, 0],
    ]);
    // Nowy sezon zaczyna się od zera.
    expect(seasonRanking(history, new Date("2027-01-01T08:00:00Z"))).toEqual({ rows: [], games: 0 });
  });

  it("archiwum sezonów od najnowszego", () => {
    const now = new Date("2027-01-05T12:00:00Z");
    const history = [
      game("a", "2027-01-03T12:00:00Z", "Ola", "Ala"),
      game("b", "2026-12-20T12:00:00Z", "Ala", "Ola"),
      game("c", "2026-11-20T12:00:00Z", "Ala", "Ola"),
      game("d", "2026-08-20T12:00:00Z", "Ola", "Ala"),
    ];
    const seasons = computeSeasons(history, now);
    expect(seasons.map((s) => [s.key, s.games, s.done, s.rows[0].name])).toEqual([
      ["2027-1", 1, false, "Ola"],
      ["2026-4", 2, true, "Ala"],
      ["2026-3", 1, true, "Ola"],
    ]);
    expect(seasons[1].rows[0].trend).toBeUndefined(); // zakończony sezon bez strzałek

    // Nazwy od organizatora; nazwany sezon bez gier też jest na liście.
    const named = computeSeasons(history, now, new Map([["2026-4", "Puchar Mikołaja"], ["2026-2", "Wiosna"]]));
    expect(named.map((s) => [s.key, s.name, s.games])).toEqual([
      ["2027-1", undefined, 1],
      ["2026-4", "Puchar Mikołaja", 2],
      ["2026-3", undefined, 1],
      ["2026-2", "Wiosna", 0],
    ]);
    expect(seasonLabel("2026-4", "Puchar Mikołaja")).toBe("Puchar Mikołaja");
    expect(seasonLabel("2026-4")).toBe("Sezon IV 2026");
  });
});
