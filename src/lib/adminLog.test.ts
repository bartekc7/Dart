import { describe, expect, it } from "vitest";
import { adminHref, dayLabel, oldestDay, parseDay, parseTypes, shiftDay, toggleType } from "./adminLog";

const now = new Date("2026-12-09T13:00:00Z");

describe("filtry rejestru w panelu admina", () => {
  it("dzień z adresu albo dziś (czas polski)", () => {
    expect(parseDay(undefined, now)).toBe("2026-12-09");
    expect(parseDay("2026-12-01", now)).toBe("2026-12-01");
    expect(parseDay("2026-02-30", now)).toBe("2026-12-09");
    expect(parseDay("bzdura", now)).toBe("2026-12-09");
    expect(parseDay("2026-12-10", now)).toBe("2026-12-09");
    // 23:30 UTC 9 grudnia to już 10 grudnia w Polsce.
    expect(parseDay(undefined, new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
  });

  it("typy: tylko znane, bez powtórzeń, w stałej kolejności", () => {
    expect(parseTypes("duel_start,app_open,nie_ma,app_open")).toEqual(["app_open", "duel_start"]);
    expect(parseTypes(["game_end", "app_open"])).toEqual(["app_open", "game_end"]);
    expect(parseTypes(undefined)).toEqual([]);
  });

  it("przesuwanie dnia przez zmianę czasu i koniec miesiąca", () => {
    expect(shiftDay("2026-10-25", -1)).toBe("2026-10-24");
    expect(shiftDay("2026-03-29", 1)).toBe("2026-03-30");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(oldestDay(now)).toBe("2026-09-10");
  });

  it("opis dnia", () => {
    expect(dayLabel("2026-12-09", now)).toBe("Dziś");
    expect(dayLabel("2026-12-08", now)).toBe("Wczoraj");
    expect(dayLabel("2026-12-07", now)).toMatch(/^Pon.*7 grudnia$/);
    expect(dayLabel("2025-12-07", now)).toContain("2025");
  });

  it("pigułki typów", () => {
    expect(toggleType([], "duel_start")).toEqual(["duel_start"]);
    expect(toggleType(["duel_start"], "app_open")).toEqual(["app_open", "duel_start"]);
    expect(toggleType(["app_open", "duel_start"], "app_open")).toEqual(["duel_start"]);
    expect(toggleType(["duel_start"], "duel_start")).toEqual([]);
  });

  it("adres z filtrami", () => {
    expect(adminHref({}, now)).toBe("/admin");
    expect(adminHref({ dzien: "2026-12-09" }, now)).toBe("/admin");
    expect(adminHref({ liga: "L1", gracz: "M1", dzien: "2026-12-08", typ: ["app_open", "duel_end"] }, now)).toBe(
      "/admin?liga=L1&gracz=M1&dzien=2026-12-08&typ=app_open,duel_end",
    );
    expect(adminHref({ gracz: "M1" }, now)).toBe("/admin");
  });
});
