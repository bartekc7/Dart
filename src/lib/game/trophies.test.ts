import { describe, expect, it } from "vitest";
import { seasonTrophies, type TrophyGame } from "./trophies";

const turn = (playerId: string, scored: number, bust = false) => ({ playerId, scored, bust });

/** Gra do 101 w grudniu 2026: `order` to klasyfikacja od 1. miejsca. */
const game = (day: number, order: string[], turns = [turn(order[0], 60), turn(order[0], 41)], target = 101): TrophyGame => ({
  finishedAt: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
  target,
  turns,
  results: order.map((memberId, i) => ({ memberId, place: i + 1 })),
});

const after = new Date("2027-01-02T12:00:00Z");
const kinds = (games: TrophyGame[], me: string, now = after) => seasonTrophies(games, me, now).flatMap((s) => s.trophies.map((t) => t.kind));

describe("trofea sezonu", () => {
  it("przyznaje dopiero po zakończeniu sezonu", () => {
    const games = [game(1, ["ola", "kuba"]), game(2, ["ola", "kuba"])];
    expect(seasonTrophies(games, "ola", new Date("2026-12-31T20:00:00Z"))).toEqual([]);
    expect(seasonTrophies(games, "ola", after)).toEqual([
      {
        season: "2026-4",
        trophies: [
          { kind: "gold", detail: "1. miejsce w sezonie" },
          { kind: "boot", detail: "2 wygrane" },
          { kind: "rocket", detail: "seria 60" },
          { kind: "flash", detail: "101 w 2 serie" },
          { kind: "streak", detail: "2 wygrane z rzędu" },
        ],
      },
    ]);
    expect(seasonTrophies(games, "kuba", after)).toEqual([]);
  });

  it("remis: Złotą Rzutkę i Buta dostają obaj, resztę ten, kto był pierwszy", () => {
    const games = [game(1, ["ola", "kuba"]), game(2, ["kuba", "ola"])];
    expect(kinds(games, "ola")).toEqual(["gold", "boot", "rocket", "flash"]);
    expect(kinds(games, "kuba")).toEqual(["gold", "boot"]);
  });

  it("passę przerywa tylko własna przegrana, a Błyskawica liczy się przy najczęstszym celu", () => {
    const games = [
      game(1, ["ola", "kuba"]),
      game(2, ["marek", "kuba"], [turn("marek", 51), turn("marek", 0, true), turn("marek", 50)]),
      game(3, ["ola", "marek"]),
      game(4, ["kuba", "marek"], [turn("kuba", 51)], 51),
    ];
    expect(kinds(games, "ola")).toContain("streak");
    expect(kinds(games, "ola")).toContain("flash");
    expect(kinds(games, "kuba")).not.toContain("flash");
  });

  it("żartobliwe trafiają do najsłabszych, a Łyżka nie do kogoś z jedną grą", () => {
    const turns = [turn("ola", 101), turn("ewa", 0), turn("ewa", 0), turn("ewa", 0, true)];
    const games = [1, 2, 3].map((d) => game(d, ["ola", "kuba", "marek", "ewa"], turns));
    games.push(game(4, ["ola", "nowy", "kuba", "marek", "ewa", "gosc"]));
    expect(kinds(games, "ewa")).toEqual(["spoon", "crown", "wall"]);
    // Kuba, Marek i Ewa nie wygrali ani razu; Ślimaka bierze pierwszy z nich.
    expect(kinds(games, "kuba")).toEqual(["snail"]);
    expect(kinds(games, "gosc")).toEqual([]);
  });

  it("Łyżka nie istnieje przy trzech graczach", () => {
    const games = [1, 2, 3].map((d) => game(d, ["ola", "kuba", "marek"]));
    expect(kinds(games, "marek")).not.toContain("spoon");
  });
});
