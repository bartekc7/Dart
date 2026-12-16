import { describe, expect, it } from "vitest";
import {
  computeMonths,
  daysLeft,
  formatChange,
  homeCard,
  monthGenitive,
  monthKey,
  monthTitle,
  prevMonth,
  titlesOf,
  type MonthGame,
} from "./monthly";

const t = (playerId: string, scored: number, bust = false) => ({ playerId, scored, bust });

/** Gra, w której każdy gracz rzuca dwie serie po `avg[id]` punktów. */
const g = (finishedAt: string, avg: Record<string, number>, extra: MonthGame["turns"] = []): MonthGame => ({
  finishedAt,
  results: Object.keys(avg).map((memberId, i) => ({ memberId, place: i + 1 })),
  turns: [...Object.entries(avg).flatMap(([id, s]) => [t(id, s), t(id, s)]), ...extra],
});

/** `n` gier w danym miesiącu (kolejne dni). */
const many = (month: string, n: number, avg: Record<string, number>) =>
  Array.from({ length: n }, (_, i) => g(`${month}-${String(i + 2).padStart(2, "0")}T18:00:00Z`, avg));

const now = new Date("2026-12-16T12:00:00Z");

describe("miesiące w czasie polskim", () => {
  it("gra tuż po północy 1 grudnia czasu polskiego należy do grudnia", () => {
    expect(monthKey("2026-11-30T23:30:00Z")).toBe("2026-12");
    expect(monthKey("2026-11-30T22:30:00Z")).toBe("2026-11");
    expect(monthKey("2026-06-30T22:30:00Z")).toBe("2026-07"); // czas letni: UTC+2
  });

  it("nazwy, sąsiednie miesiące i procenty", () => {
    expect(monthTitle("2026-12")).toBe("Grudzień 2026");
    expect(monthGenitive("2026-11")).toBe("listopada");
    expect(prevMonth("2026-01")).toBe("2025-12");
    expect(prevMonth("2026-10")).toBe("2026-09");
    expect(daysLeft(new Date("2026-12-16T11:00:00Z"))).toBe(16);
    expect(daysLeft(new Date("2026-02-28T11:00:00Z"))).toBe(1);
    expect(formatChange(0.184)).toBe("+18%");
    expect(formatChange(-0.12)).toBe("−12%");
  });
});

describe("Gracz i Rozczarowanie miesiąca", () => {
  // Październik: norma Ali 30, Oli 40, Eli 50 (5 gier każdy).
  const oct = many("2026-10", 5, { a: 30, o: 40, e: 50 });

  it("największy wzrost i największy spadek wobec wcześniejszych gier", () => {
    const months = computeMonths([...oct, ...many("2026-11", 3, { a: 36, o: 41, e: 40 })], now);
    const nov = months.find((m) => m.key === "2026-11")!;
    expect(nov.done).toBe(true);
    expect(nov.best).toEqual(["a"]); // +20%
    expect(nov.worst).toEqual(["e"]); // −20%
    expect(nov.rows.map((r) => [r.memberId, Math.round(r.change! * 100)])).toEqual([
      ["a", 20],
      ["o", 2],
      ["e", -20],
    ]);
    expect(nov.rows[0]).toMatchObject({ games: 3, avg: 36, norm: 30 });
    expect(titlesOf(months, "a")).toEqual({ best: ["2026-11"], worst: [] });
    expect(titlesOf(months, "e")).toEqual({ best: [], worst: ["2026-11"] });
    // Pierwszy miesiąc ligi nie ma z czym porównać.
    expect(months.find((m) => m.key === "2026-10")).toMatchObject({ best: [], worst: [] });
  });

  it("zmiana poniżej 10% nie daje wyróżnienia", () => {
    const [nov] = computeMonths([...oct, ...many("2026-11", 3, { a: 32, o: 38, e: 50 })], now);
    expect(nov.best).toEqual([]);
    expect(nov.worst).toEqual([]);
  });

  it("za mało gier w miesiącu albo wcześniej – gracz nie jest porównywany", () => {
    const months = computeMonths(
      [
        ...many("2026-10", 4, { a: 30, o: 40, n: 10 }),
        g("2026-10-20T18:00:00Z", { a: 30, o: 40 }),
        // Nowy gracz n ma tylko 4 wcześniejsze gry; o gra w listopadzie tylko dwa razy.
        ...many("2026-11", 2, { a: 45, o: 60, n: 60 }),
        g("2026-11-20T18:00:00Z", { a: 45, n: 60 }),
      ],
      now,
    );
    const nov = months[0];
    expect(nov.best).toEqual(["a"]);
    expect(nov.rows.find((r) => r.memberId === "n")).toMatchObject({ norm: null, qualified: false });
    expect(nov.rows.find((r) => r.memberId === "o")).toMatchObject({ games: 2, qualified: false });
  });

  it("przekroczenia nie liczą się do średniej", () => {
    const [nov] = computeMonths(
      [
        ...oct,
        ...many("2026-11", 2, { a: 30, o: 40, e: 50 }),
        g("2026-11-20T18:00:00Z", { a: 30, o: 40, e: 50 }, [t("a", 0, true), t("a", 100, true)]),
      ],
      now,
    );
    expect(nov.rows.find((r) => r.memberId === "a")!.avg).toBe(30);
  });

  it("równa zmiana = wyróżnienie dzielone", () => {
    const [nov] = computeMonths([...oct, ...many("2026-11", 3, { a: 36, o: 48, e: 50 })], now);
    expect(nov.best.sort()).toEqual(["a", "o"]);
  });

  it("bieżący miesiąc nie jest zakończony i nie daje tytułu; gry solo się nie liczą", () => {
    const solo: MonthGame = { finishedAt: "2026-12-01T18:00:00Z", results: [{ memberId: "a", place: 1 }], turns: [t("a", 180)] };
    const months = computeMonths([...oct, ...many("2026-12", 3, { a: 39, o: 40, e: 50 }), solo], now);
    expect(months[0]).toMatchObject({ key: "2026-12", done: false, games: 3, best: ["a"] });
    expect(titlesOf(months, "a").best).toEqual([]);
  });
});

describe("karta na ekranie głównym", () => {
  const games = [...many("2026-10", 5, { a: 30, o: 40, e: 50 }), ...many("2026-11", 3, { a: 36, o: 40, e: 40 })];

  it("w pierwszym tygodniu pokazuje wyróżnionych z poprzedniego miesiąca", () => {
    const at = new Date("2026-12-03T10:00:00Z");
    expect(homeCard(computeMonths(games, at), at)).toEqual({
      kind: "done",
      key: "2026-11",
      best: [{ memberId: "a", change: expect.closeTo(0.2) }],
      worst: [{ memberId: "e", change: expect.closeTo(-0.2) }],
    });
  });

  it("potem kto prowadzi w bieżącym albo pusta karta", () => {
    const at = new Date("2026-12-16T10:00:00Z");
    expect(homeCard(computeMonths(games, at), at)).toEqual({ kind: "empty", key: "2026-12", daysLeft: 16 });
    const dec = many("2026-12", 3, { a: 30, o: 50, e: 45 });
    const card = homeCard(computeMonths([...games, ...dec], at), at);
    expect(card).toMatchObject({ kind: "race", key: "2026-12", daysLeft: 16, best: [{ memberId: "o" }], worst: [] });
  });
});
